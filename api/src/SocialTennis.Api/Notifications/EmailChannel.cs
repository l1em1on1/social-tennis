using Microsoft.Extensions.Options;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Email;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Notifications by email (ADR-0040), through <see cref="IEmailSender"/>, so the provider is the Email
/// section's, as for sign-in links. It knows no kinds of notification: it renders the message with
/// <see cref="EmailTemplate"/>, the template every email uses, and sends one email to each User, never one with every
/// address on it.
/// </summary>
/// <remarks>
/// The title is the subject and the heading, each line a paragraph, the link the button, and the files go attached.
/// Links go to the web app, whose address is the sign-in link's (<see cref="AuthOptions.VerifyUrlBase"/>): the same
/// site, so no second setting to keep in step. An address the provider refuses is logged, and the rest still go.
/// </remarks>
public sealed class EmailChannel(IEmailSender sender, IOptions<AuthOptions> authOptions, ILogger<EmailChannel> logger) : INotificationChannel
{
    public DeliveryChannel Channel => DeliveryChannel.Email;

    public async Task DeliverAsync(
        NotificationMessage message, Guid clubId, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken)
    {
        var site = new Uri(new Uri(authOptions.Value.VerifyUrlBase), "/");
        var button = message.Link is { } link ? new EmailButton(link.Text, new Uri(site, link.Path).AbsoluteUri) : null;
        var body = EmailTemplate.Write(site, message.Title, message.Lines, button, canTurnOff: true);
        IReadOnlyList<OutgoingAttachment> attachments =
            [.. message.Attachments.Select(file => new OutgoingAttachment(file.Name, file.ContentType, file.Content))];

        foreach (var recipient in recipients)
        {
            try
            {
                await sender.SendAsync(
                    new OutgoingEmail(recipient.Email, message.Title, body.PlainText, body.Html, attachments), cancellationToken);
            }
            catch (EmailDeliveryException exception)
            {
                logger.LogError(exception, "The email to User {UserId} wasn't accepted", recipient.UserId);
            }
        }
    }
}
