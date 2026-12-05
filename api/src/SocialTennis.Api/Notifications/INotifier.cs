namespace SocialTennis.Api.Notifications;

/// <summary>
/// The one thing feature code knows about notifications (#22, ADR-0040): it raises one, for the Users it concerns.
/// Whether anything is sent, on which channel, through which provider, and when, is decided behind it.
/// </summary>
/// <remarks>
/// Raise it once the action is saved (after the transaction commits), so nobody hears of a change that was rolled
/// back. It returns at once and never throws: a notification can't fail or slow the action that raised it.
/// </remarks>
public interface INotifier
{
    void Raise(Notification notification, NotificationAudience audience);
}

/// <summary>Hands a raised notification to the <see cref="INotificationQueue"/>, and keeps any failure from the action.</summary>
public sealed class Notifier(INotificationQueue queue, ILogger<Notifier> logger) : INotifier
{
    public void Raise(Notification notification, NotificationAudience audience)
    {
        if (audience.PlayerIds.Count == 0)
        {
            return;
        }

        try
        {
            queue.Enqueue(new QueuedNotification(notification, audience));
        }
        // Whatever the queue is (#360 picks the real one), a failure to take the notification is logged, not thrown:
        // the action that raised it is already saved.
        catch (Exception exception)
        {
            logger.LogError(exception, "Couldn't queue a {Notification} notification", notification.GetType().Name);
        }
    }
}
