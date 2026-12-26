using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// Those already named still play, and can still be removed. Holds the League's results lock, as naming one does.
/// </summary>
public static class SetSubstitutesAllowed
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid leagueId,
        SetSubstitutesAllowedRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueResultsLock.BeginAsync(db, leagueId, cancellationToken);
        var changed = await db.Leagues
            .Where(l => l.Id == leagueId)
            .ExecuteUpdateAsync(league => league.SetProperty(l => l.SubstitutesAllowed, request.Allowed!.Value), cancellationToken);
        if (changed == 0)
        {
            return TypedResults.NotFound();
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
