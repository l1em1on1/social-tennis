using System.Diagnostics.CodeAnalysis;
using System.Threading.Channels;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// In memory (ADR-0040): one queued as the app crashes is lost, and a failed delivery isn't tried again.
/// A scheduled job starts no hosted service, so Program.cs stops this once the job is done, which delivers what's
/// queued.
/// </summary>
[SuppressMessage("Naming", "CA1711", Justification = "A queue of messages to deliver, not a collection type.")]
public sealed class InProcessNotificationQueue(IServiceScopeFactory scopes, ILogger<InProcessNotificationQueue> logger)
    : BackgroundService, INotificationQueue
{
    /// <summary>
    /// Far more than a club raises at once. Past it a notification is dropped and logged, so a runaway can't fill the
    /// memory.
    /// </summary>
    public const int Capacity = 1000;

    private readonly Channel<QueuedNotification> queue = Channel.CreateBounded<QueuedNotification>(
        new BoundedChannelOptions(Capacity) { SingleReader = true, FullMode = BoundedChannelFullMode.Wait });

    private readonly CancellationTokenSource stopDeadline = new();

    private readonly Lock stopGate = new();

    private Task? stopped;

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
        // Until the app is asked to stop, and not a notification after: StopAsync delivers what's left, within the
        // shutdown timeout. Reading on here would deliver past it, into a service provider already disposed.
        try
        {
            while (!stoppingToken.IsCancellationRequested && await queue.Reader.WaitToReadAsync(stoppingToken))
            {
                while (!stoppingToken.IsCancellationRequested && queue.Reader.TryRead(out var notification))
                {
                    // Not stoppingToken: one under way when the stop comes is finished, unless the stop runs out of time.
                    await DeliverAsync(notification, stopDeadline.Token);
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Stopping: StopAsync delivers what's left.
        }
    }

    /// <summary>
    /// The host can ask twice at once, and two stops would each drain the queue, one returning while the other still
    /// delivers.
    /// </summary>
    public override Task StopAsync(CancellationToken cancellationToken)
    {
        lock (stopGate)
        {
            // Started here, not on another thread: by the time StopAsync returns, ExecuteAsync has been told to stop.
            return stopped ??= StopOnceAsync(cancellationToken);
        }
    }

    private async Task StopOnceAsync(CancellationToken cancellationToken)
    {
        await base.StopAsync(cancellationToken);

        // Out of time: cut off the delivery under way, and deliver nothing more.
        if (cancellationToken.IsCancellationRequested)
        {
            await stopDeadline.CancelAsync();
        }

        while (!cancellationToken.IsCancellationRequested && queue.Reader.TryRead(out var notification))
        {
            await DeliverAsync(notification, cancellationToken);
        }

        if (queue.Reader.Count > 0)
        {
            logger.LogError("The API stopped with {Count} notifications still queued; they weren't sent", queue.Reader.Count);
        }
    }

    public override void Dispose()
    {
        // The base first: it stops ExecuteAsync reading, so nothing asks for the deadline's token once it's gone.
        base.Dispose();
        stopDeadline.Dispose();
    }

    private async Task DeliverAsync(QueuedNotification notification, CancellationToken cancellationToken)
    {
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            await scope.ServiceProvider.GetRequiredService<NotificationDispatcher>().DispatchAsync(notification, cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(
                "The API stopped while a {Notification} notification was being delivered; it may not have reached everyone",
                notification.Notification.GetType().Name);
        }
        // Anything else at all: the next notification still goes, and the action that raised this one is long done.
        catch (Exception exception)
        {
            logger.LogError(exception, "Couldn't deliver a {Notification} notification", notification.Notification.GetType().Name);
        }
    }
}
