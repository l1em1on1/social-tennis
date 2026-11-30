using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A Manager allows or stops Substitutes in a League (#11), at any time, even after the start (owner, 2026-11-28).
/// Stopping them refuses new or changed ones; those already named still play, and can still be removed.
/// </summary>
/// <remarks>
/// It holds the League's results lock, as naming a Substitute does, so a nomination can't land after the change.
/// </remarks>
public static class SetSubstitutesAllowed
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid leagueId,
        SetSubstitutesAllowedRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var transaction = await GameScores.LockResultsAsync(db, leagueId, cancellationToken);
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
