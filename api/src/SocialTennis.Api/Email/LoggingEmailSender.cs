namespace SocialTennis.Api.Email;

/// <summary>
/// Dev-mode delivery: writes the email to the application log, so a sign-in
/// link is retrievable locally without a mail provider (#3). An attached file
/// is named, with its type and size, not written out. The address is masked
/// (<see cref="MaskAddress"/>): a hosted API without email logs this way too
/// (#107), and its logs leave the app.
/// </summary>
public class LoggingEmailSender(ILogger<LoggingEmailSender> logger) : IEmailSender
{
    public Task SendAsync(OutgoingEmail email, CancellationToken cancellationToken)
    {
        var to = MaskAddress(email.To);
        if (email.Attachments is not { Count: > 0 } attachments)
        {
            logger.LogInformation("Email for {To}: {Subject}\n{Body}", to, email.Subject, email.PlainText);
            return Task.CompletedTask;
        }

        logger.LogInformation(
            "Email for {To}: {Subject}\n{Body}\nAttached: {Attachments}",
            to,
            email.Subject,
            email.PlainText,
            string.Join(", ", attachments.Select(a => $"{a.Name} ({a.ContentType}, {a.Content.Length} bytes)")));
        return Task.CompletedTask;
    }

    /// <summary>
    /// An address as the log shows it (CodeQL alerts #3 and #4; owner, 2026-12-05): its first character, <c>***</c>,
    /// then the <c>@</c> and domain, so <c>alex.morgan@example.com</c> is <c>a***@example.com</c>. A one-character
    /// local part looks the same, its length hidden; with nothing before the <c>@</c>, just <c>***@</c> and the domain.
    /// Without an <c>@</c> it isn't an address, so nothing of it shows: <c>***</c>.
    /// </summary>
    public static string MaskAddress(string address)
    {
        // The last @: a quoted local part may hold one, a domain can't.
        var at = address.LastIndexOf('@');
        return at < 0 ? "***" : $"{address[..Math.Min(at, 1)]}***{address[at..]}";
    }
}
