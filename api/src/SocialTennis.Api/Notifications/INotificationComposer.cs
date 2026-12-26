namespace SocialTennis.Api.Notifications;

public interface INotificationComposer
{
    Type Kind { get; }

    /// <summary>None when there's nothing to say any more, such as when the Game has gone meanwhile.</summary>
    Task<NotificationMessage?> ComposeAsync(Notification notification, CancellationToken cancellationToken);
}

public abstract class NotificationComposer<T> : INotificationComposer
    where T : Notification
{
    public Type Kind => typeof(T);

    Task<NotificationMessage?> INotificationComposer.ComposeAsync(Notification notification, CancellationToken cancellationToken) =>
        ComposeAsync((T)notification, cancellationToken);

    public abstract Task<NotificationMessage?> ComposeAsync(T notification, CancellationToken cancellationToken);
}
