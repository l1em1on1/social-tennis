using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// For Scores from now on: one the other side was asked about still waits for them, and one already entered isn't asked
/// about. Holds the League's results lock, as entering one does.
/// </summary>
public static class SetConfirmScores
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid leagueId,
        SetConfirmScoresRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueResultsLock.BeginAsync(db, leagueId, cancellationToken);
        var changed = await db.Leagues
            .Where(l => l.Id == leagueId)
            .ExecuteUpdateAsync(league => league.SetProperty(l => l.ConfirmScores, request.Confirm!.Value), cancellationToken);
        if (changed == 0)
        {
            return TypedResults.NotFound();
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
