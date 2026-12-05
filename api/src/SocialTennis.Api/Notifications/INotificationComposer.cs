namespace SocialTennis.Api.Notifications;

/// <summary>
/// Writes one kind of notification as a <see cref="NotificationMessage"/> (ADR-0040): the only part that knows what a
/// kind says. <see cref="NotificationDispatcher"/> picks the composer by the notification's type, and the channels
/// never see the kind. Implement it through <see cref="NotificationComposer{T}"/>.
/// </summary>
public interface INotificationComposer
{
    /// <summary>The kind it writes: a concrete <see cref="Notification"/> type.</summary>
    Type Kind { get; }

    /// <summary>The message, or none when there's nothing to say any more (the Game has gone meanwhile).</summary>
    Task<NotificationMessage?> ComposeAsync(Notification notification, CancellationToken cancellationToken);
}

/// <summary>A composer for one kind of notification, <typeparamref name="T"/>; registered in <c>AddNotifications</c>.</summary>
public abstract class NotificationComposer<T> : INotificationComposer
    where T : Notification
{
    public Type Kind => typeof(T);

    Task<NotificationMessage?> INotificationComposer.ComposeAsync(Notification notification, CancellationToken cancellationToken) =>
        ComposeAsync((T)notification, cancellationToken);

    /// <inheritdoc cref="INotificationComposer.ComposeAsync"/>
    public abstract Task<NotificationMessage?> ComposeAsync(T notification, CancellationToken cancellationToken);
}
