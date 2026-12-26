namespace SocialTennis.Api.Jobs;

/// <summary>
/// Run once, then exit (ADR-0019): the app is hosted scaled to zero, so nothing runs in the background. Must be
/// idempotent: running it twice, or late, gives the same result.
/// </summary>
public interface IJob
{
    string Name { get; }

    Task RunAsync(CancellationToken cancellationToken);
}
