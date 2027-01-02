using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Clubs;

public static class GetClubStats
{
    public static async Task<Results<Ok<StatsResponse>, NotFound>> HandleAsync(
        Guid clubId,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        bool recent = false,
        CancellationToken cancellationToken = default)
    {
        var userId = user.UserId();
        if (await ClubMembers.Active(db)
            .Where(m => m.ClubId == clubId && m.Player.UserId == userId)
            .Select(m => new { m.Club.Name, m.Club.TimeZone })
            .FirstOrDefaultAsync(cancellationToken) is not { } club)
        {
            return TypedResults.NotFound();
        }

        var today = ClubCalendar.Today(club.TimeZone, clock);
        var start = ClubCalendar.StatsStart(today, recent);
        var courts = await SocialResults.ReadAsync(db, db.Socials.Where(s => s.ClubId == clubId), userId, today, recent, cancellationToken);
        var stats = new ClubStats();
        foreach (var court in courts)
        {
            var game = court.First();
            stats.CountResult(game.Won, game.Lost);
            foreach (var player in court)
            {
                if (player.PlayerId is { } id)
                {
                    stats.Played(id, player.Name, player.Yours, player.Won.CompareTo(player.Lost), player.Won, player.Lost);
                }
            }
        }

        await stats.AddMatchesAsync(db.GamesPlayed.Where(p => p.Game.Stage.League.ClubId == clubId
            && p.Game.Score!.PlayedOn >= start && p.Game.Score.PlayedOn <= today), userId, cancellationToken);

        await stats.AddChallengesAsync(
            ChallengeQueries.SeenByClub(db, clubId, clock.GetUtcNow()).Where(c => c.Date >= start && c.Date <= today), userId, cancellationToken);

        return TypedResults.Ok(stats.Summary(club.Name));
    }
}
