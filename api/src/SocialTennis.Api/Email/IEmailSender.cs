namespace SocialTennis.Api.Email;

/// <summary>One email to one recipient, with both bodies a mail client may pick from, and any files it carries.</summary>
/// <param name="Attachments">Files sent with it, such as a Game's calendar file (#22); none when left out.</param>
public record OutgoingEmail(
    string To, string Subject, string PlainText, string Html, IReadOnlyList<OutgoingAttachment>? Attachments = null);

/// <summary>A file sent with an email.</summary>
/// <param name="Name">The file's name as the recipient sees it, such as <c>game-2030-12-12.ics</c>.</param>
/// <param name="ContentType">Its media type, such as <c>text/calendar</c>.</param>
/// <param name="Content">The file's bytes.</param>
public record OutgoingAttachment(string Name, string ContentType, byte[] Content);

/// <summary>
/// The single seam for sending email (#19). Call sites compose an
/// <see cref="OutgoingEmail"/> and never learn which provider carries it; the
/// provider is chosen by the "Email" configuration section alone.
/// </summary>
public interface IEmailSender
{
    /// <exception cref="EmailDeliveryException">The provider did not accept the email.</exception>
    Task SendAsync(OutgoingEmail email, CancellationToken cancellationToken);
}

/// <summary>
/// The provider refused or could not be reached. Thrown by every provider in
/// place of its own exception types, so a call site can treat "the email
/// didn't go" as an expected outcome without knowing the provider.
/// </summary>
public class EmailDeliveryException(string message, Exception innerException)
    : Exception(message, innerException);
