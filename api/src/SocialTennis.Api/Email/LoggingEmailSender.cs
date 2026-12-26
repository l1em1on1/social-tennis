namespace SocialTennis.Api.Email;

/// <summary>
/// The address is masked: a hosted API without email logs this way too, and its logs leave the app.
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
    /// alex.morgan@example.com is a***@example.com, and a one-character local part looks the same, its length hidden.
    /// Without an @ it isn't an address, so nothing of it shows.
    /// </summary>
    public static string MaskAddress(string address)
    {
        // The last @: a quoted local part may hold one, a domain can't.
        var at = address.LastIndexOf('@');
        return at < 0 ? "***" : $"{address[..Math.Min(at, 1)]}***{address[at..]}";
    }
}
