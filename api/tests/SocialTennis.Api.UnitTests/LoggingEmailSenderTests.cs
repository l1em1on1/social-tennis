using Microsoft.Extensions.Logging;
using SocialTennis.Api.Email;

namespace SocialTennis.Api.UnitTests;

/// <summary>
/// The Log email provider (CodeQL alerts #3 and #4): enough of the address to tell whose email it is, and all a
/// developer reads there, the subject, the sign-in link and the files.
/// </summary>
public class LoggingEmailSenderTests
{
    [Theory]
    [InlineData("alex.morgan@example.com", "a***@example.com")]
    // One character before the @ looks like any other: its length is hidden.
    [InlineData("a@example.com", "a***@example.com")]
    [InlineData("@example.com", "***@example.com")]
    // A quoted local part may hold an @; the domain follows the last one.
    [InlineData("\"a@b\"@example.com", "\"***@example.com")]
    // Not an address: nothing of it shows.
    [InlineData("not-an-address", "***")]
    [InlineData("", "***")]
    public void An_address_shows_its_first_character_and_its_domain(string address, string logged) =>
        Assert.Equal(logged, LoggingEmailSender.MaskAddress(address));

    [Fact]
    public async Task The_log_keeps_the_subject_the_link_and_the_files_but_not_the_address()
    {
        var log = new CapturedLog();
        var link = "https://app.example.test/auth/verify?token=abc123";

        await new LoggingEmailSender(log).SendAsync(
            new OutgoingEmail(
                "alex.morgan@example.com",
                "Your sign-in link for Hits & Giggles",
                $"Here's your sign-in link\n\n{link}",
                "<p>Here's your sign-in link</p>",
                [new OutgoingAttachment("game-2030-12-12.ics", "text/calendar", new byte[42])]),
            CancellationToken.None);

        var line = Assert.Single(log.Lines);
        Assert.StartsWith("Email for a***@example.com: Your sign-in link for Hits & Giggles\n", line);
        Assert.Contains(link, line);
        Assert.EndsWith("Attached: game-2030-12-12.ics (text/calendar, 42 bytes)", line);
        Assert.DoesNotContain("alex.morgan", line);
    }

    private sealed class CapturedLog : ILogger<LoggingEmailSender>
    {
        public List<string> Lines { get; } = [];

        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Lines.Add(formatter(state, exception));
    }
}
