using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// One lock per League for its results. Every write to a Game's Score or played state takes it, and so does closing
/// the Stage, so a close sees every result it counts and none lands after. Read the Game's state after taking it.
/// </summary>
internal static class LeagueResultsLock
{
    /// <summary>Opens a transaction holding the lock for this League, released at commit or rollback.</summary>
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.LeagueResults, leagueId, cancellationToken);

    /// <summary>Takes the lock for this League in the transaction already open, as closing a Stage does beside the League's entry lock.</summary>
    public static Task TakeAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.LeagueResults, leagueId, cancellationToken);
}
