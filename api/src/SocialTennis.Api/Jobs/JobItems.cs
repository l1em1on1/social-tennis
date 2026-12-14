using SocialTennis.Api.Data;

namespace SocialTennis.Api.Jobs;

/// <summary>
/// A job's work, one item at a time (a League, an account, a Club): an item that throws is logged and left for the
/// next run, the rest are still done, and the job then ends as failed, so the failure shows as a failed execution.
/// </summary>
internal sealed class JobItems(TennisDbContext db, ILogger logger)
{
    private int failed;

    /// <summary>
    /// Does one item's work. Each starts with nothing tracked from the one before, a failed one's unsaved changes
    /// included. A job that's being stopped stops: nothing is caught then.
    /// </summary>
    public async Task RunAsync(string kind, Guid id, Func<Task> work, CancellationToken cancellationToken)
    {
        try
        {
            await work();
        }
        catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
        {
            failed++;
            logger.LogError(exception, "{Kind} {Id} failed. Carrying on with the rest.", kind, id);
        }

        db.ChangeTracker.Clear();
    }

    /// <summary>Ends the job as failed (<see cref="JobRunner.Failed"/>) if any item threw.</summary>
    public void ThrowIfAnyFailed()
    {
        if (failed > 0)
        {
            throw new InvalidOperationException($"{failed} of the job's items failed. Each is logged above.");
        }
    }
}
