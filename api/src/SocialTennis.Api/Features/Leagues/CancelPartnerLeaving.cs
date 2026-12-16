using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The League's Manager takes back a doubles Team's partner leaving at the close (<see cref="PartnerLeavesAtClose"/>):
/// the Player stays after all, or the Manager named the wrong one. It goes, as if never asked, with the
/// Player's request it came from, as a Player taking back a waiting request does (<see cref="CancelWithdrawal"/>). The
/// close no longer waits on the Team. A slip is put right by saying the other Player leaves at the close.
/// </summary>
/// <remarks>Nobody in the Team leaving at the close changes nothing. No such League, or no such Team in it: 404.</remarks>
public static class CancelPartnerLeaving
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid leagueId,
        Guid teamId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        // The locks the close takes, so the close sees it waiting or gone, never half-way.
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        await LeagueResultsLock.TakeAsync(db, leagueId, cancellationToken);
        if (!await db.Teams.AnyAsync(t => t.Id == teamId && t.LeagueId == leagueId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        await db.WithdrawalRequests
            .Where(r => r.LeagueId == leagueId && r.TeamId == teamId && r.Status == WithdrawalStatus.PartnerLeaving)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
