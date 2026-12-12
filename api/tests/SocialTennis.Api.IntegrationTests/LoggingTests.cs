using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Logs leave the app (Log Analytics keeps them for 30 days), so no sign-in
/// link, session token or join code may appear in them, nor a query string,
/// which can hold what someone typed in a search. The email sender is the
/// capturing one here; the Log email provider writes the link on purpose and is
/// only allowed where that is the point.
/// </summary>
public class LoggingTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    /// <summary>Every log event at every level, with its scopes, as text.</summary>
    private sealed class CapturingLoggerProvider : ILoggerProvider, ISupportExternalScope
    {
        public ConcurrentQueue<string> Lines { get; } = new();

        private IExternalScopeProvider scopes = new LoggerExternalScopeProvider();

        public ILogger CreateLogger(string categoryName) => new Logger(this, categoryName);

        public void SetScopeProvider(IExternalScopeProvider scopeProvider) => scopes = scopeProvider;

        public void Dispose()
        {
        }

        private sealed class Logger(CapturingLoggerProvider provider, string category) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state)
                where TState : notnull => provider.scopes.Push(state);

            public bool IsEnabled(LogLevel logLevel) => true;

            public void Log<TState>(
                LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
            {
                var scopeText = new List<string>();
                provider.scopes.ForEachScope((scope, list) => list.Add(scope?.ToString() ?? ""), scopeText);
                var values = state is IEnumerable<KeyValuePair<string, object?>> pairs
                    ? string.Join(" ", pairs.Select(p => $"{p.Key}={p.Value}"))
                    : "";
                provider.Lines.Enqueue(
                    $"{category} {formatter(state, exception)} {values} {string.Join(" ", scopeText)} {exception}");
            }
        }
    }

    /// <summary>A Production host whose every log event, at every level, reaches <paramref name="capture"/>.</summary>
    private WebApplicationFactory<Program> EveryLevel(CapturingLoggerProvider capture) =>
        factory.WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment(Environments.Production);
            // The factory's capturing sender replaces the Log provider; this
            // only lets the host start in Production.
            builder.UseSetting("Email:AllowLogProvider", "true");
            builder.ConfigureLogging(logging =>
            {
                logging.AddProvider(capture);
                logging.SetMinimumLevel(LogLevel.Trace);
                logging.AddFilter(_ => true);
            });
        });

    /// <summary>Signs <paramref name="client"/> in through its own host, and returns the link and the session.</summary>
    private async Task<(string Link, string Session)> SignInAsync(HttpClient client)
    {
        var email = $"logging-{Guid.NewGuid():N}@example.test";
        (await client.PostAsJsonAsync("/auth/magic-link", new { email })).EnsureSuccessStatusCode();
        var link = factory.Sender.TokenFor(email);
        var redeemed = await client.PostAsJsonAsync("/auth/sessions", new { token = link });
        var session = (await redeemed.Content.ReadFromJsonAsync<RedeemMagicLinkResponse>())!.Token;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session);
        return (link, session);
    }

    [Fact]
    public async Task No_sign_in_link_or_session_token_appears_in_any_log_line()
    {
        var capture = new CapturingLoggerProvider();
        using var host = EveryLevel(capture);
        using var client = host.CreateClient();

        // A whole sign-in: request a link, redeem it, use the session, sign out.
        var (link, session) = await SignInAsync(client);
        (await client.GetAsync("/auth/me")).EnsureSuccessStatusCode();
        (await client.DeleteAsync("/auth/sessions/current")).EnsureSuccessStatusCode();

        // The capture sees request-level logging, so an empty result means something.
        Assert.Contains(capture.Lines, line => line.Contains("/auth/sessions", StringComparison.Ordinal));
        Assert.DoesNotContain(capture.Lines, line => line.Contains(link, StringComparison.Ordinal));
        Assert.DoesNotContain(capture.Lines, line => line.Contains(session, StringComparison.Ordinal));
    }

    [Fact]
    public async Task Each_request_is_one_line_with_its_path_status_and_time_but_not_its_query()
    {
        var capture = new CapturingLoggerProvider();
        using var host = factory.WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment(Environments.Production);
            builder.UseSetting("Email:AllowLogProvider", "true");
            // The app's own levels, unlike the test above: what production writes is the point.
            builder.ConfigureLogging(logging => logging.AddProvider(capture));
        });
        using var client = host.CreateClient();
        var search = $"search-{Guid.NewGuid():N}";

        await client.GetAsync($"/users?q={search}");
        // A probe's requests aren't logged, so the search's is the only line.
        await client.GetAsync("/health");

        var line = Assert.Single(capture.Lines, line => line.StartsWith("Microsoft.AspNetCore.HttpLogging", StringComparison.Ordinal));
        Assert.Contains("Method=GET", line, StringComparison.Ordinal);
        Assert.Contains("Path=/users", line, StringComparison.Ordinal);
        Assert.Contains("StatusCode=401", line, StringComparison.Ordinal);
        Assert.Contains("Duration=", line, StringComparison.Ordinal);
        Assert.DoesNotContain(capture.Lines, line => line.Contains(search, StringComparison.Ordinal));
    }

    [Fact]
    public async Task No_join_link_code_appears_in_any_log_line()
    {
        var code = await factory.JoinCodeAsync(await factory.AClubIdAsync());
        var capture = new CapturingLoggerProvider();
        using var host = EveryLevel(capture);
        using var client = host.CreateClient();
        await SignInAsync(client);
        var player = await (await client.PostAsJsonAsync("/players", new { name = "Sam" })).Content.ReadFromJsonAsync<CreatePlayerResponse>();

        // Opening the link, then asking through it.
        (await client.LookUpJoinLinkAsync(code)).EnsureSuccessStatusCode();
        (await client.AskThroughJoinLinkAsync(code, player!.Id)).EnsureSuccessStatusCode();

        Assert.Contains(capture.Lines, line => line.Contains("/join-links", StringComparison.Ordinal));
        Assert.DoesNotContain(capture.Lines, line => line.Contains(code, StringComparison.Ordinal));
    }
}
