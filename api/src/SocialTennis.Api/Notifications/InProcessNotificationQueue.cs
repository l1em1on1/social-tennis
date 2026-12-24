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
/// What it doesn't do, and a real queue service would: keep notifications across a restart (one queued as the app
/// stops abruptly, or crashes, is lost), retry a failed delivery, or pace email under Azure's sending limits.
/// </para>
/// <para>
/// A scheduled job starts no hosted service, so what it raises waits until it's done: <c>Program.cs</c> then stops this,
/// which delivers what's queued.
/// </para>
/// <para>
/// On a graceful stop (a deploy, or scaling in) the background service stops reading and finishes the one it is
/// delivering; <see cref="StopAsync"/> then delivers what is still queued. All of it within the host's shutdown
/// timeout: at the timeout the one under way is cut off (and logged: it may have reached some of its Users), and
/// how many were left is logged. Asked to stop more than once, it stops once, and every caller waits for it.
/// </para>
/// </remarks>
[SuppressMessage("Naming", "CA1711", Justification = "A queue of messages to deliver, not a collection type.")]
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

    /// <summary>Cancelled when a stop runs out of time: it cuts off the delivery the background service has under way.</summary>
    private readonly CancellationTokenSource stopDeadline = new();

    private readonly Lock stopGate = new();

    /// <summary>The one stop, once it's asked for.</summary>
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
    /// Stops once, however often it's asked: every caller waits for that one stop, on the first caller's token. The
    /// host can ask twice at once (the tests' host does, as the test stops it and the app's own run stops it too),
    /// and two stops would each drain the queue, one returning while the other still delivers.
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
        // Stops ExecuteAsync reading, and waits for the one it's delivering, or for the token: the shutdown timeout.
        await base.StopAsync(cancellationToken);

        // Hosted services' guidance: once the token is cancelled, abort what's under way and return promptly. So out of
        // time, the delivery ExecuteAsync still has under way is cut off, and nothing more is delivered.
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
