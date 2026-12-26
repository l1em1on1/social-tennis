using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// One lock per League for its requests, participants and Teams. Every write to them takes it first, so an approval
/// and a Manager's add of the same Player can't both insert the participant, and a second press can't race the first
/// into a duplicate-key error.
/// </summary>
internal static class LeagueEntryLock
{
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.LeagueEntry, leagueId, cancellationToken);

    /// <summary>In the transaction already open, for a caller that takes another lock first.</summary>
    public static Task TakeAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.LeagueEntry, leagueId, cancellationToken);
}
