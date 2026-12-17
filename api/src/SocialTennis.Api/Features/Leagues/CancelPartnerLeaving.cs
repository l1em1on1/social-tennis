using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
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
/// <remarks>
/// No such League, or no such Team in it: 404. A leaving settled meanwhile, by another Manager withdrawing the Team or
/// putting the new partner in, is a 409 <c>already-decided</c>: the Player has left, so they can't stay. Nobody in the
/// Team ever leaving changes nothing. A Team that swapped a partner before, with nobody leaving now, can't be told from
/// one settled meanwhile, so it's a 409 too.
/// </remarks>
public static class CancelPartnerLeaving
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid teamId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        // The locks the close takes, so the close sees it waiting or gone, never half-way.
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        await LeagueResultsLock.TakeAsync(db, leagueId, cancellationToken);
        if (await db.Teams
                .Where(t => t.Id == teamId && t.LeagueId == leagueId)
                .Select(t => new { Withdrawn = t.WithdrawnAt != null })
                .SingleOrDefaultAsync(cancellationToken) is not { } team)
        {
            return TypedResults.NotFound();
        }

        var deleted = await db.WithdrawalRequests
            .Where(r => r.LeagueId == leagueId && r.TeamId == teamId && r.Status == WithdrawalStatus.PartnerLeaving)
            .ExecuteDeleteAsync(cancellationToken);
        if (deleted == 0 && (team.Withdrawn || await db.WithdrawalRequests.AnyAsync(
                r => r.TeamId == teamId && r.Status == WithdrawalStatus.PartnerSwapped, cancellationToken)))
        {
            return Refusals.Conflict(RefusalCode.AlreadyDecided, title: "The Player leaving has left already.");
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
