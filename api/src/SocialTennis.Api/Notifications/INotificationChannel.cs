namespace SocialTennis.Api.Notifications;

/// <summary>A User a notification goes to (CONTEXT.md, User): their account, and the address it signs in with.</summary>
public sealed record NotificationRecipient(Guid UserId, string Email);

/// <summary>
/// One way of telling Users (ADR-0040): email now (<see cref="EmailChannel"/>); push and in-app are for #360. Each
/// renders a notification its own way, and only the kinds it carries. Adding a channel is a class that implements
/// this and a line in <see cref="NotificationsServiceCollectionExtensions.AddNotifications"/>, nothing else.
/// </summary>
/// <remarks>
/// <see cref="NotificationDispatcher"/> calls it with the recipients already decided: the switches and who holds
/// which Player aren't a channel's business. A failure may throw: it is logged, and the other channels still go.
/// </remarks>
public interface INotificationChannel
{
    /// <summary>Tells these Users, or does nothing for a kind of notification this channel doesn't carry.</summary>
    Task DeliverAsync(Notification notification, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken);
}
