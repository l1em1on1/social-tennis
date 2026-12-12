using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Players;

/// <summary>
/// One lock per Player for saving their default times. A save deletes them and
/// inserts the new ones: two at once would both insert, and one would fail on
/// the key. With the lock they take turns, and the last one stands. Deleting
/// the Player's User takes it too, so a save can't write times back for what
/// is by then a Former player.
/// </summary>
internal static class DefaultTimesLock
{
    /// <summary>Opens a transaction holding the lock for this Player, released at commit or rollback.</summary>
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid playerId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.DefaultTimes, playerId, cancellationToken);

    /// <summary>Takes the lock for this Player inside the caller's open transaction.</summary>
    public static Task TakeAsync(TennisDbContext db, Guid playerId, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.DefaultTimes, playerId, cancellationToken);
}
