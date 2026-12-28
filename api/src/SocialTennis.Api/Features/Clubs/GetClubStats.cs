using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Clubs;

public static class GetClubStats
{
    public static async Task<Results<Ok<GetClubStatsResponse>, NotFound>> HandleAsync(
        Guid clubId,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        bool recent = false,
        CancellationToken cancellationToken = default)
    {
        var userId = user.UserId();
        var club = await ClubMembers.Active(db)
            .Where(m => m.ClubId == clubId && m.Player.UserId == userId)
            .Select(m => new { m.Club.Name, m.Club.TimeZone })
            .FirstOrDefaultAsync(cancellationToken);
        if (club is null)
        {
            return TypedResults.NotFound();
        }

        var today = ClubCalendar.Today(club.TimeZone, clock);
        var start = ClubCalendar.StatsStart(today, recent);
        var courts = await SocialResults.ReadAsync(db, db.Socials.Where(s => s.ClubId == clubId), userId, today, recent, cancellationToken);
        var socials = new ClubStats();
        foreach (var court in courts)
        {
            var game = court.First();
            // Roll invitation-only Socials into one total. No guest names, private event details or links leave here.
            socials.CountResult(game.EventName is null ? null : game.SocialId, game.EventName);
            foreach (var player in court)
            {
                if (player.PlayerId is { } id)
                {
                    socials.Played(id, player.Name, player.Yours, player.Won.CompareTo(player.Lost), player.Won, player.Lost);
                }
            }
        }

        // GamesPlayed keeps the actual lineup, including substitutes and previous partners.
        var played = await db.GamesPlayed
            .Where(p => p.Game.Stage.League.ClubId == clubId && p.Game.VoidedAt == null && p.Game.Score != null
                && p.Game.Score.PlayedOn >= start && p.Game.Score.PlayedOn <= today)
            .Select(p => new
            {
                p.GameId,
                p.LeagueId,
                p.Game.Stage.League.Name,
                p.Game.Stage.League.ScoreFormat,
                p.Game.Score!.Sets,
                p.Game.Score.Winner,
                p.Side,
                p.PlayerId,
                PlayerName = p.Player.Name,
                Yours = p.Player.UserId == userId,
            }).ToListAsync(cancellationToken);
        var leagues = new ClubStats();
        foreach (var match in played.GroupBy(p => p.GameId))
        {
            var score = match.First();
            leagues.CountResult(score.LeagueId, score.Name);
            var (first, second) = Standings.GamesOf(score.ScoreFormat, score.Sets);
            foreach (var player in match)
            {
                var (won, lost) = player.Side == 1 ? (first, second) : (second, first);
                leagues.Played(player.PlayerId, player.PlayerName, player.Yours, player.Side == score.Winner ? 1 : -1, won, lost);
            }
        }

        return TypedResults.Ok(new GetClubStatsResponse(
            club.Name, socials.PlayerIds.Union(leagues.PlayerIds).Count(), socials.Summary(), leagues.Summary()));
    }
}
