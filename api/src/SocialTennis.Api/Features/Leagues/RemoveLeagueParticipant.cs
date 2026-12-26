using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// Their approved Join Request goes too, so they may ask again; a rejected one stays. Once the League has started,
/// leaving is a Withdrawal, except for a Team off the ladder.
/// </summary>
public static class RemoveLeagueParticipant
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid playerId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        if (!await db.Leagues.AnyAsync(l => l.Id == leagueId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var teamId = await db.LeagueParticipants
            .Where(p => p.LeagueId == leagueId && p.PlayerId == playerId)
            .Select(p => p.TeamId)
            .SingleOrDefaultAsync(cancellationToken);
        if (teamId is { } placed && await LeagueLadder.IsInPlayAsync(db, leagueId, placed, cancellationToken))
        {
            return LeagueLadder.InPlay();
        }

        await LeagueEntry.RemoveAsync(db, leagueId, playerId, cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
