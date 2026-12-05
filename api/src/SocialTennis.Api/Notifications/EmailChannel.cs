using Microsoft.Extensions.Options;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Email;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Notifications by email (ADR-0040), through <see cref="IEmailSender"/> (#19), so the provider is the Email
/// section's, as for sign-in links. One email to each User, never one with every address on it. Each kind of
/// notification it carries has its own writer; a kind it doesn't carry sends nothing.
/// </summary>
/// <remarks>
/// Links go to the web app, whose address is the sign-in link's (<see cref="AuthOptions.VerifyUrlBase"/>): the same
/// site, so no second setting to keep in step. An address the provider refuses is logged, and the rest still go.
/// </remarks>
public sealed class EmailChannel(
    IEmailSender sender,
    TennisDbContext db,
    IOptions<AuthOptions> authOptions,
    TimeProvider clock,
    ILogger<EmailChannel> logger) : INotificationChannel
{
    public async Task DeliverAsync(
        Notification notification, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken)
    {
        var site = new Uri(new Uri(authOptions.Value.VerifyUrlBase), "/");
        var email = notification switch
        {
            GameDateAgreed agreed => await GameDateAgreedEmail.WriteAsync(db, agreed, site, clock.GetUtcNow(), cancellationToken),
            _ => null,
        };
        if (email is null)
        {
            return;
        }

        foreach (var recipient in recipients)
        {
            try
            {
                await sender.SendAsync(email with { To = recipient.Email }, cancellationToken);
            }
            catch (EmailDeliveryException exception)
            {
                logger.LogError(
                    exception,
                    "The {Notification} email to User {UserId} wasn't accepted",
                    notification.GetType().Name,
                    recipient.UserId);
            }
        }
    }
}
