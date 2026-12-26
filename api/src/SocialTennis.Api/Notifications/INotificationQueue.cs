using System.Diagnostics.CodeAnalysis;

namespace SocialTennis.Api.Notifications;

public sealed record QueuedNotification(Notification Notification, NotificationAudience Audience);

/// <summary>The seam for a real queue service (ADR-0040).</summary>
[SuppressMessage("Naming", "CA1711", Justification = "A queue of messages to deliver, not a collection type.")]
public interface INotificationQueue
{
    /// <summary>Returns at once: delivery happens later, elsewhere.</summary>
    void Enqueue(QueuedNotification notification);
}
