using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Players;

/// <summary>
/// One lock per Player for saving their default times (#276). A save deletes
/// them and inserts the new ones: two at once would both insert, and one would
/// fail on the key. With the lock they take turns, and the last one stands.
/// </summary>
internal static class DefaultTimesLock
{
    /// <summary>Opens a transaction holding the lock for this Player, released at commit or rollback.</summary>
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid playerId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.DefaultTimes, playerId, cancellationToken);
}
