using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A Player's Games this Stage, by League (#42): each League they're in whose
/// current Stage is open, with its deadline, their Division and their Games
/// with any Score and who stands in for whom (#11), and whether the Stage is
/// held up and on what; and the Games they stand in, in any League (#11). Home
/// shows it; it reads each ladder as the ladder does (<see cref="StageLadder"/>).
/// </summary>
/// <remarks>
/// The holder's only: another User's Player is a 404, as for their Leagues
/// (<see cref="GetPlayerLeagues"/>). A Player removed from a Club, or who left
/// it, no longer sees its Leagues (#109). A League not started, or ended, has
/// nothing owed, so it isn't listed.
/// </remarks>
public static class GetPlayerGames
{
    public static async Task<Results<Ok<GetPlayerGamesResponse>, NotFound>> HandleAsync(
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (!await db.Players.AnyAsync(p => p.Id == playerId && p.UserId == userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var leagues = await db.LeagueParticipants
            .Where(p => p.PlayerId == playerId
                && db.ClubMemberships.Any(m => m.ClubId == p.League.ClubId && m.PlayerId == playerId && m.Status == ClubMembershipStatus.Active))
            .Select(p => new
            {
                p.LeagueId,
                p.TeamId,
                p.League.Name,
                ClubName = p.League.Club.Name,
                p.League.Club.TimeZone,
                p.League.Type,
                p.League.ScoreFormat,
                p.League.StandingsMode,
                Stage = p.League.Stages
                    .OrderByDescending(s => s.Number)
                    .Select(s => new { s.Id, s.Number, s.StartDate, s.EndDate, Closed = s.ClosedAt != null })
                    .FirstOrDefault(),
            })
            .Where(l => l.Stage != null && !l.Stage.Closed)
            .ToListAsync(cancellationToken);

        var items = new List<PlayerGamesLeague>();
        foreach (var league in leagues.OrderBy(l => l.Stage!.EndDate).ThenBy(l => l.Name))
        {
            var stage = league.Stage!;
            var (divisions, awaiting) = await StageLadder.BuildAsync(db, stage.Id, open: true, league.ScoreFormat, league.Type, league.StandingsMode, cancellationToken);
            var division = league.TeamId is { } teamId
                ? divisions.FirstOrDefault(d => d.Competitors.Any(c => c.TeamId == teamId))
                : null;
            var own = division is null
                ? []
                : division.Games
                    .Select(g => (Game: g, First: SideOf(g.FirstTeamId, g.FirstPartnerTeamId), Second: SideOf(g.SecondTeamId, g.SecondPartnerTeamId)))
                    .Where(g => g.First.Contains(league.TeamId!.Value) || g.Second.Contains(league.TeamId!.Value))
                    .ToList();
            // A scored Game's regulars as they were when it was played (#21 part 4), from the record kept with its Score:
            // each Player who played, or the regular a sub stood in for. After a partner swap the Team has a new pair,
            // and its earlier results are the old pair's: they're shown to those who played them, with their partners.
            var scored = own.Where(g => g.Game.Score is not null).Select(g => g.Game.Id).ToList();
            var regularsThen = (await db.GamesPlayed
                    .Where(p => scored.Contains(p.GameId))
                    .Select(p => new
                    {
                        p.GameId,
                        p.Side,
                        PlayerId = p.ReplacedPlayerId ?? p.PlayerId,
                        Name = p.ReplacedPlayerId == null ? p.Player.Name : p.ReplacedPlayer!.Name,
                    })
                    .ToListAsync(cancellationToken))
                .ToLookup(p => p.GameId);
            own = [.. own.Where(g => g.Game.Score is null || regularsThen[g.Game.Id].Any(p => p.PlayerId == playerId))];
            // Who stands in for whom in each (#11): the ladder names the Teams' regulars.
            var lineups = await GameLineups.OfAsync(db, [.. own.Select(g => g.Game.Id)], cancellationToken);
            var games = own
                .Select(g =>
                {
                    // A Side is one Team, or in Foursomes two Players' Teams of one (ADR-0036): partners are the rest of yours.
                    var yourSide = g.First.Contains(league.TeamId!.Value) ? 1 : 2;
                    var (ours, theirs) = yourSide == 1 ? (g.First, g.Second) : (g.Second, g.First);
                    var players = (IEnumerable<Guid> teams) =>
                        teams.SelectMany(team => division!.Competitors.Single(c => c.TeamId == team).Players);
                    // A scored Game names the regulars it was played by; one still to play, the Teams as they are.
                    var then = (int side) => regularsThen[g.Game.Id].Where(p => p.Side == side).OrderBy(p => p.Name).Select(p => (p.PlayerId, p.Name));
                    var (partners, opponents) = g.Game.Score is null
                        ? (players(ours).Select(p => (p.PlayerId, p.Name)), players(theirs).Select(p => (p.PlayerId, p.Name)))
                        : (then(yourSide), then(3 - yourSide));
                    return new PlayerGame(
                        g.Game.Id,
                        yourSide,
                        [.. partners.Where(p => p.PlayerId != playerId).Select(p => p.Name)],
                        [.. opponents.Select(p => p.Name)],
                        g.Game.Score,
                        g.Game.NotPlayed,
                        g.Game.Date,
                        g.Game.StartTime,
                        g.Game.Court,
                        [.. lineups[g.Game.Id].Substitutes.Select(e => new PlayerGameSubstitute(e.Name, e.SubForPlayerId!.Value, e.SubFor!))]);
                })
                .ToList();
            items.Add(new PlayerGamesLeague(
                league.LeagueId,
                league.Name,
                league.ClubName,
                new LeagueStageSummary(stage.Number, stage.StartDate, stage.EndDate),
                division?.Number,
                StageDates.DeadlinePassed(stage.EndDate, league.TimeZone, clock),
                awaiting.UnscoredGameIds.Count,
                awaiting.Ties.Count,
                games,
                awaiting.PartnersLeaving.Count));
        }

        return TypedResults.Ok(new GetPlayerGamesResponse(items, await StandingInAsync(db, playerId, cancellationToken), new PageInfo(items.Count)));
    }

    /// <summary>
    /// The Games the Player plays as a Substitute (#11) whose Stage is open, in Leagues of Clubs they're an active
    /// member of: named for one not yet scored, or recorded as having played one.
    /// </summary>
    private static async Task<IReadOnlyList<StandingInGame>> StandingInAsync(TennisDbContext db, Guid playerId, CancellationToken cancellationToken)
    {
        var games = await db.Games
            .Where(g => g.Stage.ClosedAt == null
                && db.ClubMemberships.Any(m => m.ClubId == g.Stage.League.ClubId && m.PlayerId == playerId && m.Status == ClubMembershipStatus.Active)
                && (db.GamesPlayed.Any(p => p.GameId == g.Id && p.PlayerId == playerId && p.ReplacedPlayerId != null)
                    || (g.Score == null && db.GameSubstitutes.Any(s => s.GameId == g.Id && s.SubstitutePlayerId == playerId))))
            .Select(g => new
            {
                g.Id,
                g.LeagueId,
                LeagueName = g.Stage.League.Name,
                ClubName = g.Stage.League.Club.Name,
                g.Stage.League.ScoreFormat,
                Stage = new LeagueStageSummary(g.Stage.Number, g.Stage.StartDate, g.Stage.EndDate),
                Score = g.Score == null ? null : new { g.Score.Winner, g.Score.Retired, g.Score.Sets },
                NotPlayed = g.VoidedAt != null,
                g.Date,
                g.StartTime,
                g.Court,
            })
            .ToListAsync(cancellationToken);
        var lineups = await GameLineups.OfAsync(db, [.. games.Select(g => g.Id)], cancellationToken);
        return
        [
            .. games
                .Select(g => (Game: g, Lineup: lineups[g.Id], You: lineups[g.Id].Plays.FirstOrDefault(e => e.PlayerId == playerId)))
                .Where(g => g.You?.SubForPlayerId is not null)
                .OrderBy(g => g.Game.Date is null)
                .ThenBy(g => g.Game.Date)
                .ThenBy(g => g.Game.StartTime)
                .ThenBy(g => g.Game.LeagueName)
                .ThenBy(g => g.Game.Id)
                .Select(g => new StandingInGame(
                    g.Game.Id,
                    g.Game.LeagueId,
                    g.Game.LeagueName,
                    g.Game.ClubName,
                    g.Game.Stage,
                    g.You!.Side,
                    g.You.SubForPlayerId!.Value,
                    g.You.SubFor!,
                    [.. g.Lineup.Plays.Where(e => e.Side == g.You.Side && e.PlayerId != playerId).Select(e => e.Name)],
                    [.. g.Lineup.Plays.Where(e => e.Side != g.You.Side).Select(e => e.Name)],
                    g.Game.Score is { } score ? new LadderGameScore(score.Winner, score.Retired, SetScore.Of(g.Game.ScoreFormat, score.Sets)) : null,
                    g.Game.NotPlayed,
                    g.Game.Date,
                    g.Game.StartTime,
                    g.Game.Court)),
        ];
    }

    private static Guid[] SideOf(Guid team, Guid? partner) => partner is { } other ? [team, other] : [team];
}
