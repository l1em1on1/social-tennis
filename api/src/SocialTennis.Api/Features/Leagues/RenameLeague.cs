using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

public static class RenameLeague
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid leagueId,
        RenameLeagueRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var name = request.Name.Trim();
        var renamed = await db.Leagues
            .Where(l => l.Id == leagueId)
            .ExecuteUpdateAsync(league => league.SetProperty(l => l.Name, name), cancellationToken);
        return renamed == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
