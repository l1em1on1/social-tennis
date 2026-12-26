using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Players;

/// <summary>
/// A save deletes them and inserts the new ones, so two at once would both insert, and one would fail on the key.
/// Deleting the Player's User takes it too, so a save can't write times back for a Former player.
/// </summary>
internal static class DefaultTimesLock
{
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid playerId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.DefaultTimes, playerId, cancellationToken);

    /// <summary>For deleting a User, which takes several in one transaction.</summary>
    public static Task TakeAsync(TennisDbContext db, Guid playerId, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.DefaultTimes, playerId, cancellationToken);
}
