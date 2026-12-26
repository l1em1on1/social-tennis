namespace SocialTennis.Api.Notifications;

public sealed record NotificationRecipient(Guid UserId, string Email);

/// <summary>The names are configuration keys.</summary>
public enum DeliveryChannel
{
    Email,
    InApp,
    Push,
}

/// <summary>A failure may throw: it's logged, and the other channels still go.</summary>
public interface INotificationChannel
{
    DeliveryChannel Channel { get; }

    Task DeliverAsync(NotificationMessage message, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken);
}
