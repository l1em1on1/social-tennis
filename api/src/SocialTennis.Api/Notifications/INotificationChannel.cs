namespace SocialTennis.Api.Notifications;

/// <summary>A User a notification goes to (CONTEXT.md, User): their account, and the address it signs in with.</summary>
public sealed record NotificationRecipient(Guid UserId, string Email);

/// <summary>Configuration keys. Only registered channels can deliver.</summary>
public enum DeliveryChannel
{
    Email,
    InApp,
    Push,
}

/// <summary>
/// One way of telling Users (ADR-0040): in the app (<see cref="InAppChannel"/>) and by email (<see cref="EmailChannel"/>). A channel knows
/// no kinds of notification: it renders a <see cref="NotificationMessage"/>, which a composer wrote, its own way.
/// Register the implementation in <see cref="NotificationsServiceCollectionExtensions.AddNotifications"/>.
/// </summary>
/// <remarks>
/// <see cref="NotificationDispatcher"/> calls it with the message and the recipients already decided: the switches
/// and who holds which Player aren't a channel's business. A failure may throw: it is logged, and the other channels
/// still go.
/// </remarks>
public interface INotificationChannel
{
    DeliveryChannel Channel { get; }

    /// <summary>Tells these Users this message, of something that happened in this Club.</summary>
    Task DeliverAsync(NotificationMessage message, Guid clubId, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken);
}
