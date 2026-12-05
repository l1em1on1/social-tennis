namespace SocialTennis.Api.Email;

/// <summary>
/// Dev-mode delivery: writes the email to the application log, so a sign-in
/// link is retrievable locally without a mail provider (#3). An attached file
/// is named, with its type and size, not written out.
/// </summary>
public class LoggingEmailSender(ILogger<LoggingEmailSender> logger) : IEmailSender
{
    public Task SendAsync(OutgoingEmail email, CancellationToken cancellationToken)
    {
        if (email.Attachments is not { Count: > 0 } attachments)
        {
            logger.LogInformation("Email for {To}: {Subject}\n{Body}", email.To, email.Subject, email.PlainText);
            return Task.CompletedTask;
        }

        logger.LogInformation(
            "Email for {To}: {Subject}\n{Body}\nAttached: {Attachments}",
            email.To,
            email.Subject,
            email.PlainText,
            string.Join(", ", attachments.Select(a => $"{a.Name} ({a.ContentType}, {a.Content.Length} bytes)")));
        return Task.CompletedTask;
    }
}
