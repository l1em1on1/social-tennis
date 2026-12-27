using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.Features.Leagues;

public static class DeleteLeague
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId, Guid leagueId, TennisDbContext db, CancellationToken cancellationToken)
    {
        await using var transaction = await ClubRatingsLock.BeginAsync(db, clubId, cancellationToken);
        await LeagueEntryLock.TakeAsync(db, leagueId, cancellationToken);
        await LeagueResultsLock.TakeAsync(db, leagueId, cancellationToken);

        var league = db.Leagues.Where(l => l.ClubId == clubId && l.Id == leagueId);
        // Game sides and ladder places still reference Teams when a League cascades to both Teams and Stages.
        // Clear the Stages first so those references are gone before the Teams.
        await league.SelectMany(l => l.Stages).ExecuteDeleteAsync(cancellationToken);
        if (await league.ExecuteDeleteAsync(cancellationToken) == 0)
        {
            return TypedResults.NotFound();
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
