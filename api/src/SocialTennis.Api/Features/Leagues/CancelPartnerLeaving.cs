using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// It goes as if never asked, with the Player's request it came from. A Team that swapped a partner before, with nobody
/// leaving now, can't be told from one settled meanwhile, so it's a 409 too.
/// </summary>
public static class CancelPartnerLeaving
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid teamId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        // The locks the close takes, so it sees the leaving waiting or gone.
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
            return Refusals.Conflict(RefusalCode.AlreadyDecided, "The Team has withdrawn, or the Player has already left.");
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
