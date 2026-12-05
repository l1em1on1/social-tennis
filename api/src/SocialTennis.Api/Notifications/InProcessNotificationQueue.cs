using System.Diagnostics.CodeAnalysis;
using System.Threading.Channels;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// The first, simple <see cref="INotificationQueue"/> (ADR-0040): a queue in the API's memory, delivered one
/// notification at a time by this background service, in its own scope, after the request that raised it has
/// answered. A failure is logged and goes no further.
/// </summary>
/// <remarks>
/// <para>
/// What it doesn't do, which #360's queue service will: keep notifications across a restart (one queued as the app
/// stops abruptly, or crashes, is lost), retry a failed delivery, pace email under Azure's sending limits, or run
/// in a scheduled job (a job starts no hosted service, and no job raises a notification yet).
/// </para>
/// <para>
/// On a graceful stop (a deploy, or scaling in) it delivers what is still queued, within the host's shutdown
/// timeout, before it stops.
/// </para>
/// </remarks>
[SuppressMessage("Naming", "CA1711", Justification = "It is a queue, in the sense the issue and #360 use: not a collection type.")]
public sealed class InProcessNotificationQueue(IServiceScopeFactory scopes, ILogger<InProcessNotificationQueue> logger)
    : BackgroundService, INotificationQueue
{
    /// <summary>
    /// How many may wait. Far more than a club raises at once; past it a notification is dropped and logged, so a
    /// runaway can't fill the API's memory or hold up the actions raising them.
    /// </summary>
    public const int Capacity = 1000;

    private readonly Channel<QueuedNotification> queue = Channel.CreateBounded<QueuedNotification>(
        new BoundedChannelOptions(Capacity) { SingleReader = true, FullMode = BoundedChannelFullMode.Wait });

    public void Enqueue(QueuedNotification notification)
    {
        // TryWrite never waits: on a full queue it says no, rather than holding up the action.
        if (!queue.Writer.TryWrite(notification))
        {
            logger.LogError(
                "The notification queue is full, so a {Notification} notification was dropped",
                notification.Notification.GetType().Name);
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            while (await queue.Reader.WaitToReadAsync(stoppingToken))
            {
                while (queue.Reader.TryRead(out var notification))
                {
                    // Not stoppingToken: one under way when the app is asked to stop is finished, not cut off.
                    await DeliverAsync(notification, CancellationToken.None);
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Stopping: StopAsync delivers what's left.
        }
    }

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        await base.StopAsync(cancellationToken);

        // Hosted services' guidance: the token says the stop is no longer graceful, so whatever is left then is dropped.
        while (!cancellationToken.IsCancellationRequested && queue.Reader.TryRead(out var notification))
        {
            await DeliverAsync(notification, cancellationToken);
        }

        if (queue.Reader.Count > 0)
        {
            logger.LogError("The API stopped with {Count} notifications still queued; they weren't sent", queue.Reader.Count);
        }
    }

    private async Task DeliverAsync(QueuedNotification notification, CancellationToken cancellationToken)
    {
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            await scope.ServiceProvider.GetRequiredService<NotificationDispatcher>().DispatchAsync(notification, cancellationToken);
        }
        // Anything at all: the next notification still goes, and the action that raised this one is long done.
        catch (Exception exception)
        {
            logger.LogError(exception, "Couldn't deliver a {Notification} notification", notification.Notification.GetType().Name);
        }
    }
}
