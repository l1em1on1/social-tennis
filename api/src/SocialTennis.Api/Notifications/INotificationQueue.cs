using System.Diagnostics.CodeAnalysis;

namespace SocialTennis.Api.Notifications;

/// <summary>A raised notification with who it's for, waiting to be delivered.</summary>
public sealed record QueuedNotification(Notification Notification, NotificationAudience Audience);

/// <summary>
/// Carries a raised notification from the action that raised it to <see cref="NotificationDispatcher"/>, which
/// delivers it later (ADR-0040). The first implementation is <see cref="InProcessNotificationQueue"/>; #360 picks
/// the real queue service (an outbox, or a queue in Azure) and replaces it here, with no change to the features
/// that raise notifications or the channels that deliver them.
/// </summary>
[SuppressMessage("Naming", "CA1711", Justification = "It is a queue, in the sense the issue and #360 use: not a collection type.")]
public interface INotificationQueue
{
    /// <summary>Takes the notification and returns at once: delivery happens later, elsewhere.</summary>
    void Enqueue(QueuedNotification notification);
}
