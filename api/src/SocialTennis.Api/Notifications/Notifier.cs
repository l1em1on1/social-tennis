namespace SocialTennis.Api.Notifications;

/// <summary>
/// Raise it after the transaction commits, so nobody hears of a change that was rolled back. Never throws: a
/// notification can't fail the action that raised it (ADR-0040).
/// </summary>
public sealed class Notifier(INotificationQueue queue, ILogger<Notifier> logger)
{
    public void Raise(Notification notification, NotificationAudience audience)
    {
        if (audience.IsEmpty)
        {
            return;
        }

        try
        {
            queue.Enqueue(new QueuedNotification(notification, audience));
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Couldn't queue a {Notification} notification", notification.GetType().Name);
        }
    }
}
