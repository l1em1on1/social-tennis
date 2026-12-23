using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A Player's Games this Stage, by League: each League they're in whose
/// current Stage is open, with its deadline, their Division and where they
/// stand in it, their Games with any Score and who stands in for whom, and whether
/// the Stage is held up and on what; and the Games they stand in, in any
/// League. Home shows it; it reads each ladder as the ladder does
/// (<see cref="StageLadder"/>).
/// </summary>
/// <remarks>
/// The holder's only: another User's Player is a 404, as for their Leagues
/// (<see cref="GetPlayerLeagues"/>). A Player removed from a Club, or who left
/// it, no longer sees its Leagues. A League not started, or ended, has
/// nothing owed, so it isn't listed.
/// </remarks>
public static class GetPlayerGames
{
    /// <summary>A Game the Player may stand in, as read: whether they do, and for whom, is its lineup's to say.</summary>
    private sealed record SubstituteGame(
        Guid Id,
        Guid LeagueId,
        string LeagueName,
        string ClubName,
        LeagueStageSummary Stage,
        LadderGameScore? Score,
        bool NotPlayed,
        DateOnly? Date,
        TimeOnly? StartTime,
        string? Court,
        bool Withdrawn);

    /// <summary>One of the Player's Games on a ladder, with each Side's Teams.</summary>
    private sealed record OwnGame(LadderGame Game, Guid[] First, Guid[] Second);

    public static async Task<Results<Ok<GetPlayerGamesResponse>, NotFound>> HandleAsync(
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (!await HeldPlayers.IsHeldByAsync(db, playerId, userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var members = ClubMembers.Active(db);
        var leagues = await db.LeagueParticipants
            .Where(p => p.PlayerId == playerId && members.Any(m => m.ClubId == p.League.ClubId && m.PlayerId == playerId))
            .Select(p => new
            {
                p.LeagueId,
                p.TeamId,
                p.League.Name,
                ClubName = p.League.Club.Name,
                p.League.Club.TimeZone,
                Stage = p.League.Stages
                    .OrderByDescending(s => s.Number)
                    .Select(s => new { s.Id, s.Number, s.StartDate, s.EndDate, Closed = s.ClosedAt != null })
                    .FirstOrDefault(),
            })
            .Where(l => l.Stage != null && !l.Stage.Closed)
            .OrderBy(l => l.Stage!.EndDate)
            .ThenBy(l => l.Name)
            .ThenBy(l => l.LeagueId)
            .ToListAsync(cancellationToken);
        var standingIn = await StandingInAsync(db, playerId, cancellationToken);
        var ladders = await StageLadder.BuildAsync(db, [.. leagues.Select(l => l.Stage!.Id)], cancellationToken);
        var listed = leagues
            .Select(league =>
            {
                var ladder = ladders[league.Stage!.Id];
                var division = league.TeamId is { } teamId
                    ? ladder.Divisions.FirstOrDefault(d => d.Competitors.Any(c => c.TeamId == teamId))
                    : null;
                var own = division is null ? [] : OwnGames(division, league.TeamId!.Value, ladder.RegularsThen, playerId);
                return (League: league, Ladder: ladder, Division: division, Own: own);
            })
            .ToList();
        // Who stands in for whom, in every one of these Games at once: the ladder names only the Teams' regulars.
        var lineups = await GameLineups.OfAsync(
            db, [.. listed.SelectMany(l => l.Own.Select(g => g.Game.Id)), .. standingIn.Select(g => g.Id)], cancellationToken);

        List<PlayerGamesLeague> items =
        [
            .. listed.Select(l => new PlayerGamesLeague(
                l.League.LeagueId,
                l.League.Name,
                l.League.ClubName,
                new LeagueStageSummary(l.League.Stage!.Number, l.League.Stage.StartDate, l.League.Stage.EndDate),
                l.Division?.Number,
                l.Division is null ? null : StandingOf(l.Division, l.League.TeamId!.Value),
                StageDates.DeadlinePassed(l.League.Stage.EndDate, l.League.TimeZone, clock),
                l.Ladder.Awaiting.UnscoredGameIds.Count,
                l.Ladder.Awaiting.Ties.Count,
                [.. l.Own.Select(g => PlayerGameOf(g, l.League.TeamId!.Value, l.Division!, l.Ladder.RegularsThen, lineups[g.Game.Id], playerId))],
                l.Ladder.Awaiting.PartnersLeaving.Count)),
        ];
        return TypedResults.Ok(new GetPlayerGamesResponse(items, StandingIn(standingIn, lineups, playerId), new PageInfo(items.Count)));
    }

    /// <summary>
    /// The Team's rank in its Division's Standings, as the ladder shows it. None before a Game in the Division has a
    /// Score, when every Team is level: the ladder shows no ranks then, and moves nobody (<see cref="Standings.MoveOf"/>).
    /// </summary>
    private static PlayerGamesStanding? StandingOf(LadderDivision division, Guid teamId)
    {
        if (division.Standings.All(s => s.Played == 0))
        {
            return null;
        }

        var standing = division.Standings.Single(s => s.TeamId == teamId);
        return new PlayerGamesStanding(standing.Rank, standing.Tied, division.Standings.Count);
    }

    /// <summary>
    /// The Team's Games in its Division, a scored one only if the Player played it, by the regulars the ladder
    /// recorded when it was played. After a partner swap the Team has a new pair, and its earlier results are the old
    /// pair's: they're shown to those who played them, with their partners.
    /// </summary>
    private static List<OwnGame> OwnGames(LadderDivision division, Guid teamId, ILookup<Guid, StageLadder.RegularThen> regularsThen, Guid playerId) =>
    [
        .. division.Games
            .Select(g => new OwnGame(g, SideOf(g.FirstTeamId, g.FirstPartnerTeamId), SideOf(g.SecondTeamId, g.SecondPartnerTeamId)))
            .Where(g => g.First.Contains(teamId) || g.Second.Contains(teamId))
            .Where(g => g.Game.Score is null || regularsThen[g.Game.Id].Any(p => p.PlayerId == playerId)),
    ];

    private static PlayerGame PlayerGameOf(
        OwnGame game,
        Guid teamId,
        LadderDivision division,
        ILookup<Guid, StageLadder.RegularThen> regularsThen,
        GameLineup lineup,
        Guid playerId)
    {
        // A Side is one Team, or in Foursomes two Players' Teams of one: partners are the rest of yours.
        var yourSide = game.First.Contains(teamId) ? 1 : 2;
        var (ours, theirs) = yourSide == 1 ? (game.First, game.Second) : (game.Second, game.First);
        IEnumerable<(Guid PlayerId, string Name)> Players(IEnumerable<Guid> teams) =>
            teams.SelectMany(team => division.Competitors.Single(c => c.TeamId == team).Players).Select(p => (p.PlayerId, p.Name));
        IEnumerable<(Guid PlayerId, string Name)> Then(int side) =>
            regularsThen[game.Game.Id].Where(p => p.Side == side).Select(p => (p.PlayerId, p.Name));
        // A scored Game names the regulars it was played by; one still to play, the Teams as they are.
        var (partners, opponents) = game.Game.Score is null ? (Players(ours), Players(theirs)) : (Then(yourSide), Then(3 - yourSide));
        return new PlayerGame(
            game.Game.Id,
            yourSide,
            [.. partners.Where(p => p.PlayerId != playerId).Select(p => p.Name)],
            [.. opponents.Select(p => p.Name)],
            game.Game.Score,
            game.Game.NotPlayed,
            game.Game.Date,
            game.Game.StartTime,
            game.Game.Court,
            [.. lineup.Substitutes.Select(e => new PlayerGameSubstitute(e.Name, e.SubForPlayerId!.Value, e.SubFor!))],
            division.Competitors.Any(c => c.Withdrawn && (game.First.Contains(c.TeamId) || game.Second.Contains(c.TeamId))));
    }

    /// <summary>
    /// The Games the Player may play as a Substitute whose Stage is open, in Leagues of Clubs they're an active
    /// member of: named for one not yet scored, or recorded as having played one. The earliest agreed Date first, then
    /// those with none.
    /// </summary>
    private static async Task<List<SubstituteGame>> StandingInAsync(TennisDbContext db, Guid playerId, CancellationToken cancellationToken)
    {
        var members = ClubMembers.Active(db);
        var games = await db.Games
            .Where(g => g.Stage.ClosedAt == null
                && members.Any(m => m.ClubId == g.Stage.League.ClubId && m.PlayerId == playerId)
                && (db.GamesPlayed.Any(p => p.GameId == g.Id && p.PlayerId == playerId && p.ReplacedPlayerId != null)
                    || (g.Score == null && db.GameSubstitutes.Any(s => s.GameId == g.Id && s.SubstitutePlayerId == playerId))))
            .OrderBy(g => g.Date == null)
            .ThenBy(g => g.Date)
            // On its Date, a Game with no start time first: Postgres would put it last (Npgsql's NullSortOrder).
            .ThenBy(g => g.StartTime != null)
            .ThenBy(g => g.StartTime)
            .ThenBy(g => g.Stage.League.Name)
            .ThenBy(g => g.Id)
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
                Withdrawn = g.Sides.Any(s => s.Team.WithdrawnAt != null),
            })
            .ToListAsync(cancellationToken);
        return
        [
            .. games.Select(g => new SubstituteGame(
                g.Id,
                g.LeagueId,
                g.LeagueName,
                g.ClubName,
                g.Stage,
                g.Score is { } score ? new LadderGameScore(score.Winner, score.Retired, SetScore.Of(g.ScoreFormat, score.Sets)) : null,
                g.NotPlayed,
                g.Date,
                g.StartTime,
                g.Court,
                g.Withdrawn)),
        ];
    }

    /// <summary>The Games the Player stands in, by their lineups: those that name them for someone.</summary>
    private static List<StandingInGame> StandingIn(IReadOnlyList<SubstituteGame> games, IReadOnlyDictionary<Guid, GameLineup> lineups, Guid playerId) =>
    [
        .. games
            .Select(g => (Game: g, Lineup: lineups[g.Id], You: lineups[g.Id].Plays.FirstOrDefault(e => e.PlayerId == playerId)))
            .Where(g => g.You?.SubForPlayerId is not null)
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
                g.Game.Score,
                g.Game.NotPlayed,
                g.Game.Date,
                g.Game.StartTime,
                g.Game.Court,
                g.Game.Withdrawn)),
    ];

    private static Guid[] SideOf(Guid team, Guid? partner) => partner is { } other ? [team, other] : [team];
}
