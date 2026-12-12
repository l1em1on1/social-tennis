using System.Diagnostics.CodeAnalysis;

namespace SocialTennis.Api.Notifications;

/// <summary>A raised notification with who it's for, waiting to be delivered.</summary>
public sealed record QueuedNotification(Notification Notification, NotificationAudience Audience);

/// <summary>
/// Carries a raised notification from the action that raised it to <see cref="NotificationDispatcher"/>, which
/// delivers it later (ADR-0040). The only implementation so far is <see cref="InProcessNotificationQueue"/>; a real
/// queue service (an outbox, or a queue in Azure) would replace it here, with no change to the features that raise
/// notifications or the channels that deliver them.
/// </summary>
[SuppressMessage("Naming", "CA1711", Justification = "A queue of messages to deliver, not a collection type.")]
public interface INotificationQueue
{
    /// <summary>Takes the notification and returns at once: delivery happens later, elsewhere.</summary>
    void Enqueue(QueuedNotification notification);
}
