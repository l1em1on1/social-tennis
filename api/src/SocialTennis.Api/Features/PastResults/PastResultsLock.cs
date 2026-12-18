using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// One lock per Club for its Past results. An upload replaces the Club's preview, and a save its saved upload: two at
/// once would both find none to replace, and one would fail on the index that allows one of each. A removal takes it
/// too, so a save never marks an upload that was removed meanwhile. Saving and removing change the Club's unclaimed
/// Players, so a manager giving one to someone takes it as well (<see cref="ClaimUnclaimedPlayer"/>).
/// </summary>
internal static class PastResultsLock
{
    /// <summary>Opens a transaction holding the lock for this Club, released at commit or rollback.</summary>
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid clubId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.PastResults, clubId, cancellationToken);
}
