using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpLogging;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using SocialTennis.Api;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Email;
using SocialTennis.Api.Features.Auth;
using SocialTennis.Api.Features.Clubs;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues;
using SocialTennis.Api.Features.Notifications;
using SocialTennis.Api.Features.PastResults;
using SocialTennis.Api.Features.Players;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Features.Users;
using SocialTennis.Api.Jobs;
using SocialTennis.Api.Notifications;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

// `healthcheck`: probe the running API and exit, for compose's HEALTHCHECK in
// the shell-less runtime image. Before anything else: it needs no host.
if (args is ["healthcheck"])
{
    return await HealthProbe.RunAsync();
}

// `job <name>` runs one scheduled job and exits instead of serving (ADR-0019):
// `dotnet SocialTennis.Api.dll job purge-tokens`. The job's words are taken
// off before the host reads the rest of the command line as configuration.
// ExcelDataReader's settings look up Windows-1252 as they're made, for .xls and .csv, though Past results are read
// only from .xlsx; .NET has it once code pages are registered (ExcelDataReader docs, "Code page support").
System.Text.Encoding.RegisterProvider(System.Text.CodePagesEncodingProvider.Instance);

var jobName = args is ["job", var name, ..] ? name : null;
var builder = WebApplication.CreateBuilder(jobName is null ? args : args[2..]);

// Outside Development every log event is one JSON line, so Log Analytics can
// query its fields. Scopes are included: they carry the RequestPath and
// TraceId that find the request behind an error. Development keeps the
// readable console format.
if (!builder.Environment.IsDevelopment())
{
    builder.Logging.AddJsonConsole(options =>
    {
        options.IncludeScopes = true;
        options.UseUtcTimestamp = true;
        options.TimestampFormat = "yyyy-MM-ddTHH:mm:ss.fffZ";
    });
}

// One line per request. The path without its query string: that can hold what
// someone typed in a search.
builder.Services.AddHttpLogging(options =>
{
    options.LoggingFields = HttpLoggingFields.RequestMethod
        | HttpLoggingFields.RequestPath
        | HttpLoggingFields.ResponseStatusCode
        | HttpLoggingFields.Duration;
    options.CombineLogs = true;
});

// GSS (Kerberos) encryption off: nothing here uses Kerberos, and Npgsql's
// default (Prefer) loads libgssapi_krb5 to try it, which the chiseled runtime
// image doesn't have, so every connection printed an error first. TLS is
// unaffected: that is SSL Mode, set by the connection string.
var connectionString = new NpgsqlConnectionStringBuilder(builder.Configuration.GetConnectionString("Default"))
{
    GssEncryptionMode = GssEncryptionMode.Disable,
}.ConnectionString;
builder.Services.AddDbContext<TennisDbContext>(options => options.UseNpgsql(connectionString));
builder.Services.AddOpenApi(options => options.AddOperationTransformer<AuthorizationResponseTransformer>());

// A number on the wire is a JSON number. The Web serializer defaults also read
// "5" as 5, and the OpenAPI document then types every number as a number or a
// string (ASP.NET Core docs, "Include OpenAPI metadata", numeric types). A
// number sent as text is refused, naming its field (Validation/BindingFailures).
builder.Services.ConfigureHttpJsonOptions(options => options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict);
builder.Services.AddBindingFailures();

// One clock for the whole app. Nothing reads DateTimeOffset.UtcNow directly, so
// a test can replace this and stand either side of a deadline (ADR-0016).
builder.Services.AddSingleton(TimeProvider.System);

// Every error response gets an RFC 9457 body: unhandled exceptions through
// UseExceptionHandler, bodiless 4xx/5xx (the auth 401, the rate limiter's 429)
// through UseStatusCodePages (ADR-0017).
builder.Services.AddProblemDetails();

// Tagged, so /health/ready runs it and /health doesn't (see the mappings below).
builder.Services.AddHealthChecks().AddDbContextCheck<TennisDbContext>(tags: [ReadyTag]);

// Checked at startup, as the Email section is: a host whose sign-in settings can't work fails to start.
builder.Services.AddOptions<AuthOptions>()
    .Bind(builder.Configuration.GetSection(AuthOptions.SectionName))
    .ValidateOnStart();
builder.Services.AddSingleton<IValidateOptions<AuthOptions>, AuthOptionsValidator>();
// The magic link goes out as an email; which provider carries it (the log in
// dev, a mail provider in production) is decided by the Email section alone.
builder.Services.AddEmail(builder.Configuration);
builder.Services.AddScoped<IMagicLinkSender, EmailMagicLinkSender>();
// Notifications (ADR-0040): features raise them, a queue carries them, and
// channels (email, through the same IEmailSender) deliver them after the action.
builder.Services.AddNotifications(builder.Configuration);
builder.Services
    .AddAuthentication(SessionTokenAuthenticationHandler.SchemeName)
    .AddScheme<AuthenticationSchemeOptions, SessionTokenAuthenticationHandler>(
        SessionTokenAuthenticationHandler.SchemeName, null);

builder.Services.AddAccess();

// Magic-link requests are limited per client: the BFF reports the
// browser's address in a header (Authentication/ClientAddress.cs), and each
// client gets its own fixed window. The ceiling across all clients is checked
// after this, in the handler (MagicLinkCeiling), so a client refused here
// doesn't use it up. Per-address throttling is in RequestMagicLink.
// Both windows are in memory, so each replica counts its own: enough while
// there is one (ADR-0004; ASP.NET Core docs, "Rate limiting with multiple app
// instances").
// Configured through IOptions so the limit is read when the limiter is first
// used, after test hosts have applied their configuration overrides.
builder.Services.AddRateLimiter(_ => { });
builder.Services.AddOptions<RateLimiterOptions>().Configure<IOptions<AuthOptions>>((limiter, auth) =>
{
    limiter.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    limiter.AddPolicy(AuthOptions.MagicLinkRateLimitPolicy, context =>
        RateLimitPartition.GetFixedWindowLimiter(ClientAddress.KeyOf(context), _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = auth.Value.MagicLinkRequestsPerClientPerMinute,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
        }));
});
builder.Services.AddSingleton<MagicLinkCeiling>();

builder.Services.AddJobs();

var app = builder.Build();

if (jobName is not null)
{
    var exitCode = await JobRunner.RunAsync(app.Services, jobName, CancellationToken.None);
    // The host never starts, so nothing delivers what the job raised until the queue is stopped, which empties it: in a
    // minute at most, well within the time the job has (infra/modules/compute/main.tf).
    using var minute = new CancellationTokenSource(TimeSpan.FromMinutes(1));
    await app.Services.GetRequiredService<InProcessNotificationQueue>().StopAsync(minute.Token);
    return exitCode;
}

// Schema is applied by the app itself so `docker compose up` needs no separate
// migration step (ADR-0005). EF Core guidance endorses this for dev/test and
// single-instance deployments — which v1 is; move to scripted migrations
// (`dotnet ef migrations script`) before scaling to multiple API instances.
// The IsDesignTime guard keeps `dotnet ef` tooling from triggering it.
//
// EF 9+'s own migration lock lives inside the target database, so concurrent
// hosts can still race on first-run creation of that database and its tables
// (observed in CI: parallel test hosts, 42P07 "Users already exists"). An
// advisory lock on the always-present "postgres" maintenance database
// serializes the whole step; it releases with the connection.
if (!EF.IsDesignTime)
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();

    // The lock database defaults to "postgres" because on a first run the
    // app's own database may not exist yet. A hosted Postgres (Neon, ADR-0019)
    // creates the app database up front and may not let the app's role into
    // "postgres"; there, set Database:MigrationLockDatabase to the app database.
    var lockConnectionString = new NpgsqlConnectionStringBuilder(
        db.Database.GetConnectionString())
    {
        Database = app.Configuration["Database:MigrationLockDatabase"] ?? "postgres",
        // Advisory locks are session-scoped and Npgsql's pool reset does not
        // release them — a pooled return would hold the lock until idle
        // pruning (~5 min). Unpooled, disposal closes the session and frees
        // the lock immediately.
        Pooling = false,
    }.ConnectionString;

    await using var lockConnection = new NpgsqlConnection(lockConnectionString);
    await lockConnection.OpenAsync();
    await AdvisoryLocks.TakeForMigrationsAsync(lockConnection);

    await db.Database.MigrateAsync();
}

// Before the exception handler, so a request that fails is logged with the
// status its caller got.
app.UseHttpLogging();

// The developer exception page already answers API clients with problem
// details; everywhere else an unhandled exception becomes a bare 500 problem.
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler();
}

app.UseStatusCodePages();

app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.UseBindingFailures();

// Two probes, both anonymous (callers have no session):
//   /health        the process is up. Runs no checks, so it never touches the
//                  database. For a host's liveness probe: on a scale-to-zero
//                  database, a probe that queries it every few seconds keeps
//                  it awake and spends its compute allowance (ADR-0019).
//   /health/ready  up, migrated, and able to reach Postgres. For compose
//                  healthchecks and the E2E runner.
// Their requests aren't logged: a probe every few seconds would bury the rest.
app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = _ => false })
    .AllowAnonymous()
    .WithHttpLogging(HttpLoggingFields.None);
app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains(ReadyTag),
}).AllowAnonymous().WithHttpLogging(HttpLoggingFields.None);

// Served unconditionally: the TS client is generated from /openapi/v1.json
// inside the compose network (see web's api:generate script). Anonymous for
// the same reason; the api service publishes no port (ADR-0001).
app.MapOpenApi().AllowAnonymous();

// Registration order is reflected in the OpenAPI document's path order, and
// therefore in the generated TS client — keep it stable to keep client diffs
// meaningful.
app.MapClubsEndpoints();
app.MapAuthEndpoints();
app.MapPlayersEndpoints();
app.MapUsersEndpoints();
app.MapLeaguesEndpoints();
app.MapGamesEndpoints();
app.MapSocialsEndpoints();
app.MapNotificationsEndpoints();
app.MapPastResultsEndpoints();

await app.RunAsync();
return 0;

// Exposes the entry point to WebApplicationFactory in integration tests.
public partial class Program
{
    /// <summary>Tag on health checks that /health/ready runs and /health skips.</summary>
    public const string ReadyTag = "ready";
}
