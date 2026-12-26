using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// Every write to a Game's Score or played state takes it, and so does closing the Stage, so a close sees every result
/// it counts and none lands after. So does any change to a Team on the running ladder, or to
/// a tie, so no Score or close lands in the middle of it. Read the Game's state after taking it.
/// </summary>
internal static class LeagueResultsLock
{
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.LeagueResults, leagueId, cancellationToken);

    /// <summary>In the transaction already open, after the League's entry lock.</summary>
    public static Task TakeAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.LeagueResults, leagueId, cancellationToken);
}
