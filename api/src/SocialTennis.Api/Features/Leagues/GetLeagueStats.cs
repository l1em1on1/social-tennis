using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Clubs;
using SocialTennis.Api.Features.Leagues.Queries;

namespace SocialTennis.Api.Features.Leagues;

public static class GetLeagueStats
{
    public static async Task<Results<Ok<StatsResponse>, NotFound>> HandleAsync(
        Guid leagueId, ClaimsPrincipal user, TennisDbContext db, ManagerAccess access, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var participants = LeagueReaders.Participants(db, userId);
        var league = await db.Leagues.Where(l => l.Id == leagueId)
            .Select(l => new { l.Name, Plays = participants.Any(p => p.LeagueId == l.Id) })
            .SingleOrDefaultAsync(cancellationToken);
        if (league is null || !(league.Plays || await access.RunsLeagueAsync(user, leagueId, cancellationToken)))
        {
            return TypedResults.NotFound();
        }

        var stats = new ClubStats();
        await stats.AddMatchesAsync(db.GamesPlayed.Where(p => p.LeagueId == leagueId), userId, cancellationToken);
        return TypedResults.Ok(stats.Summary(league.Name));
    }
}
