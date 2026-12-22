using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;
using SocialTennis.Api.Data;
using SocialTennis.Api.Email;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Captures emails instead of sending them. The HTTP boundary, the real
/// Postgres and the code that writes the sign-in email stay real: anything
/// touching the database is tested here, over HTTP, never against a fake or
/// in-memory provider. Pure logic with no DbContext may instead be
/// unit-tested in SocialTennis.Api.UnitTests (ADR-0009).
/// </summary>
public partial class CapturingEmailSender : IEmailSender
{
    private readonly ConcurrentDictionary<string, OutgoingEmail> _lastByRecipient = new();
    private readonly ConcurrentDictionary<string, int> _sentByRecipient = new();

    public Task SendAsync(OutgoingEmail email, CancellationToken cancellationToken)
    {
        _lastByRecipient[email.To] = email;
        _sentByRecipient.AddOrUpdate(email.To, 1, (_, sent) => sent + 1);
        return Task.CompletedTask;
    }

    /// <summary>How many emails were actually sent to this address.</summary>
    public int SentTo(string email) =>
        _sentByRecipient.GetValueOrDefault(email.Trim().ToLowerInvariant());

    /// <summary>The last email sent to this address.</summary>
    public OutgoingEmail LastTo(string email) => _lastByRecipient[email.Trim().ToLowerInvariant()];

    /// <summary>The sign-in link in the last email to this address, as its recipient would find it.</summary>
    public Uri LinkFor(string email) => new(LinkPattern().Match(LastTo(email).PlainText).Value);

    public string TokenFor(string email)
    {
        var query = LinkFor(email).Query.TrimStart('?');
        var token = query.Split('&')
            .Select(pair => pair.Split('=', 2))
            .First(kv => kv[0] == "token")[1];
        return Uri.UnescapeDataString(token);
    }

    /// <summary>The sign-in code in the last email to this address, spaced as it's shown.</summary>
    public string CodeFor(string email) => CodePattern().Match(LastTo(email).PlainText).Value;

    [GeneratedRegex(@"^\d{4} \d{4}$", RegexOptions.Multiline)]
    private static partial Regex CodePattern();

    [GeneratedRegex(@"https?://\S+")]
    private static partial Regex LinkPattern();
}

public class AuthTestFactory : WebApplicationFactory<Program>
{
    /// <summary>Listed in Auth:AdminEmails, so signing in with it is an Admin.</summary>
    public const string AdminEmail = "admin@example.test";

    public CapturingEmailSender Sender { get; } = new();

    /// <summary>
    /// The name of a database of their own, for tests that run a job: a job works on every row there is, and the other
    /// tests share one database.
    /// </summary>
    protected virtual string? OwnDatabase => null;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        if (OwnDatabase is { } database)
        {
            var connection = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__Default")) { Database = database };
            builder.UseSetting("ConnectionStrings:Default", connection.ConnectionString);
        }

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IEmailSender>();
            services.AddSingleton<IEmailSender>(Sender);
            // A query that loads more than one collection says whether it's split (docs/agents/api-endpoints.md,
            // "Queries"): EF Core's warning for one that doesn't fails the test. ConfigureDbContext adds to the app's
            // own options (EF Core docs, "DbContext configuration").
            services.ConfigureDbContext<TennisDbContext>(options =>
                options.ConfigureWarnings(warnings => warnings.Throw(RelationalEventId.MultipleCollectionIncludeWarning)));
        });
        builder.UseSetting("Auth:AdminEmails", $"someone@example.test, {AdminEmail}");
        // Test clients send no client address, so every test is one client to
        // the per-client limit. And every test in a class shares one app,
        // so one ceiling across all clients. Tests of either limit set it
        // themselves.
        builder.UseSetting("Auth:MagicLinkRequestsPerClientPerMinute", "100000");
        builder.UseSetting("Auth:MagicLinkRequestsPerMinute", "100000");
        // Off: a notification email arriving after a test's sign-in would be the "last email" TokenFor reads.
        // NotificationsTests turns them on, on hosts of its own.
        builder.UseSetting("Notifications:Enabled", "false");
    }

    /// <summary>
    /// A client signed in as a fresh User, through the real magic-link flow.
    /// The API denies by default (ADR-0017), so every test that isn't about
    /// the anonymous routes starts here.
    /// </summary>
    public Task<HttpClient> CreateSignedInClientAsync() =>
        CreateSignedInClientAsync($"player-{Guid.NewGuid():N}@example.test");

    /// <summary>A client signed in as the User with this email, creating them if need be.</summary>
    public async Task<HttpClient> CreateSignedInClientAsync(string email)
    {
        var client = CreateClient();

        var request = await client.PostAsJsonAsync("/auth/magic-link", new { email });
        request.EnsureSuccessStatusCode();
        var redeem = await client.PostAsJsonAsync("/auth/sessions", new { token = Sender.TokenFor(email) });
        redeem.EnsureSuccessStatusCode();
        var session = await redeem.Content.ReadFromJsonAsync<RedeemMagicLinkResponse>();

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session!.Token);
        return client;
    }

    private readonly SemaphoreSlim adminGate = new(1, 1);

    /// <summary>
    /// Every factory signs in the same Admin address against the one database,
    /// and redeeming a link uses up that address's other links. So the
    /// Admin's request-and-redeem never overlaps across test classes either.
    /// </summary>
    private static readonly SemaphoreSlim AdminSignInGate = new(1, 1);

    private HttpClient? adminClient;
    private Guid? clubId;

    /// <summary>
    /// The Admin named in Auth:AdminEmails, signed in once per factory and
    /// shared: don't dispose it. One sign-in, because <see cref="CapturingEmailSender.TokenFor"/>
    /// reads the newest email to an address, which two sign-ins at once would
    /// both take.
    /// </summary>
    public async Task<HttpClient> AdminClientAsync()
    {
        await adminGate.WaitAsync();
        try
        {
            if (adminClient is null)
            {
                await AdminSignInGate.WaitAsync();
                try
                {
                    adminClient = await CreateSignedInClientAsync(AdminEmail);
                }
                finally
                {
                    AdminSignInGate.Release();
                }
            }

            return adminClient;
        }
        finally
        {
            adminGate.Release();
        }
    }

    /// <summary>
    /// A client signed in as a fresh User whom the Admin has made a manager,
    /// through the API as it happens for real: of these Clubs, or of the
    /// factory's one (<see cref="AClubIdAsync"/>).
    /// </summary>
    public async Task<HttpClient> CreateManagerClientAsync(params Guid[] clubs)
    {
        var client = await CreateSignedInClientAsync($"manager-{Guid.NewGuid():N}@example.test");
        foreach (var club in clubs.Length > 0 ? clubs : [await AClubIdAsync()])
        {
            await MakeManagerAsync(client, club);
        }

        return client;
    }

    /// <summary>The Admin makes this client's User a manager of the Club.</summary>
    public async Task MakeManagerAsync(HttpClient client, Guid club)
    {
        var me = await client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me");
        var admin = await AdminClientAsync();
        (await admin.PutAsync($"/clubs/{club}/managers/{me!.UserId}", null)).EnsureSuccessStatusCode();
    }

    /// <summary>
    /// The Club's join link code, turned on by the Admin if it's off.
    /// Turning on keeps a link that's on, so parallel asks share one code, and
    /// a test that resets a link gets the new one.
    /// </summary>
    public async Task<string> JoinCodeAsync(Guid clubId)
    {
        var admin = await AdminClientAsync();
        var turnedOn = await admin.PutAsync($"/clubs/{clubId}/join-link", null);
        turnedOn.EnsureSuccessStatusCode();
        return (await turnedOn.Content.ReadFromJsonAsync<ClubJoinLink>())!.Code!;
    }

    /// <summary>The <paramref name="client"/>'s Player asks to join the Club through its join link.</summary>
    public async Task<HttpResponseMessage> AskToJoinAsync(HttpClient client, Guid clubId, Guid playerId) =>
        await client.AskThroughJoinLinkAsync(await JoinCodeAsync(clubId), playerId);

    /// <summary>
    /// A member's Rating worked out from results, as a night's run would leave it: for a test of what reads it, without
    /// the games behind it.
    /// </summary>
    public async Task WorkedOutAsync(Guid clubId, Guid playerId, int rating)
    {
        using var scope = Services.CreateScope();
        var updated = await scope.ServiceProvider.GetRequiredService<TennisDbContext>().ClubMemberships
            .Where(m => m.ClubId == clubId && m.PlayerId == playerId)
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.WorkedOutRating, rating));
        Assert.Equal(1, updated);
    }

    /// <summary>
    /// Makes the database refuse writes to some rows until disposed, for a job's item that throws: a trigger before
    /// each <paramref name="operation"/> (<c>UPDATE</c>, <c>DELETE</c>) on a row of <paramref name="table"/> that
    /// <paramref name="rows"/> matches (SQL over <c>OLD</c>), which raises once it has let <paramref name="allowed"/> through.
    /// </summary>
    public async Task<IAsyncDisposable> RefusingWritesAsync(string table, string operation, string rows, int allowed = 0)
    {
        var name = $"\"refuse_{Guid.NewGuid():N}\"";
        await RunSqlAsync(
            $"CREATE SEQUENCE {name}",
            $"""
            CREATE FUNCTION {name}() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF nextval('{name}') > {allowed} THEN RAISE EXCEPTION 'A test refuses this write.'; END IF;
                IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
                RETURN NEW;
            END $$
            """,
            $"""CREATE TRIGGER {name} BEFORE {operation} ON "{table}" FOR EACH ROW WHEN ({rows}) EXECUTE FUNCTION {name}()""");
        return new Undo(() => RunSqlAsync($"""DROP TRIGGER {name} ON "{table}" """, $"DROP FUNCTION {name}", $"DROP SEQUENCE {name}"));
    }

    private async Task RunSqlAsync(params string[] statements)
    {
        using var scope = Services.CreateScope();
        await using var connection = new NpgsqlConnection(scope.ServiceProvider.GetRequiredService<TennisDbContext>().Database.GetConnectionString());
        await connection.OpenAsync();
        foreach (var statement in statements)
        {
            await using var command = new NpgsqlCommand(statement, connection);
            await command.ExecuteNonQueryAsync();
        }
    }

    private sealed class Undo(Func<Task> undo) : IAsyncDisposable
    {
        public async ValueTask DisposeAsync() => await undo();
    }

    /// <summary>
    /// Until a statement waits for a lock that this Postgres backend's transaction holds, for up to 30 seconds: a job
    /// works through every Club before it reaches the one a test holds.
    /// </summary>
    /// <param name="holder">The backend, by its <c>pg_backend_pid()</c>.</param>
    /// <param name="waiters">How many must wait: 2 once a second has queued behind the first.</param>
    public async Task WaitingOnAsync(int holder, int waiters = 1)
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        for (var tries = 0; tries < 600; tries++)
        {
            var waiting = await db.Database
                .SqlQuery<int>($"""SELECT count(*)::int AS "Value" FROM pg_stat_activity WHERE {holder} = ANY(pg_blocking_pids(pid))""")
                .SingleAsync();
            if (waiting >= waiters)
            {
                return;
            }

            await Task.Delay(50);
        }

        Assert.Fail($"Fewer than {waiters} waited for the lock.");
    }

    /// <summary>
    /// A Club for tests that need one and don't care which. There is no seeded
    /// Club; the Admin creates this one, once per factory.
    /// </summary>
    public async Task<Guid> AClubIdAsync()
    {
        var admin = await AdminClientAsync();
        await adminGate.WaitAsync();
        try
        {
            clubId ??= await CreateClubAsync(admin);
            return clubId.Value;
        }
        finally
        {
            adminGate.Release();
        }
    }

    /// <summary>
    /// A Club of its own, which the Admin creates, so nothing of another test's shows up in it. A test class built on
    /// <see cref="ClubArrangements"/> takes one with its managers there.
    /// </summary>
    public async Task<Guid> NewClubAsync() => await CreateClubAsync(await AdminClientAsync());

    private static async Task<Guid> CreateClubAsync(HttpClient admin)
    {
        var created = await admin.PostAsJsonAsync("/clubs", new { name = $"Club {Guid.NewGuid():N}" });
        created.EnsureSuccessStatusCode();
        return (await created.Content.ReadFromJsonAsync<CreateClubResponse>())!.Id;
    }
}
