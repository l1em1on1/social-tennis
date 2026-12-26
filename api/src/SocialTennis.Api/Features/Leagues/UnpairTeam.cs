using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// On the ladder, or in a Game, a partner change is <see cref="SwapPartner"/>, which keeps the Team.
/// </summary>
public static class UnpairTeam
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid teamId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        var type = await db.Leagues
            .Where(l => l.Id == leagueId)
            .Select(l => (LeagueType?)l.Type)
            .SingleOrDefaultAsync(cancellationToken);
        if (type is null)
        {
            return TypedResults.NotFound();
        }
        if (!LeagueFormat.Of(type.Value).HasPartners)
        {
            return LeagueTeams.NotDoubles();
        }
        if (await LeagueLadder.IsInPlayAsync(db, leagueId, teamId, cancellationToken))
        {
            return LeagueLadder.InPlay();
        }
        await LeagueTeams.BreakUpAsync(db, leagueId, teamId, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
