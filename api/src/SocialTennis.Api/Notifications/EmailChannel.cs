using Microsoft.Extensions.Options;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Email;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// One email to each User, never one with every address on it. Links use the sign-in link's address
/// (<see cref="AuthOptions.VerifyUrlBase"/>), so there's no second setting to keep in step.
/// </summary>
public sealed class EmailChannel(IEmailSender sender, IOptions<AuthOptions> authOptions, ILogger<EmailChannel> logger) : INotificationChannel
{
    public DeliveryChannel Channel => DeliveryChannel.Email;

    public async Task DeliverAsync(NotificationMessage message, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken)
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
