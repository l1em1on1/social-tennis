using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A Stage's ladder as Players and Managers see it, and as its close counts
/// it: its Divisions from the top, each with its Teams, its Games
/// and their Scores, and its Standings; and what waits on the Manager. One
/// place, so the ladder and the close screen can't rank differently.
/// </summary>
public static class StageLadder
{
    /// <summary>
    /// One of a scored Game's regulars when it was played, from the record kept with its Score: a sub counts as the
    /// Player they stood in for.
    /// </summary>
    public sealed record RegularThen(Guid GameId, int Side, Guid PlayerId, string Name);

    /// <summary>The Stage as its ladder needs it: its League's settings, whether it's still open, and its places from the top.</summary>
    private sealed record LadderStage(LeagueType Type, ScoreFormat ScoreFormat, StandingsMode? StandingsMode, bool Open, List<Placed> Places)
    {
        public LeagueFormat Format { get; } = LeagueFormat.Of(Type);

        public int Divisions { get; } = Places.Select(p => p.Division).Distinct().Count();

        /// <summary>Teams that have withdrawn: their Games not played don't count against their opponents.</summary>
        public IReadOnlySet<Guid> Withdrawn { get; } = Places.Where(p => p.Competitor.Withdrawn).Select(p => p.Competitor.TeamId).ToHashSet();
    }

    private sealed record Placed(int Division, LadderCompetitor Competitor);

    /// <param name="First">Side 1's Teams, top first.</param>
    /// <param name="Second">Side 2's Teams, top first.</param>
    private sealed record SidedGame(
        Guid Id,
        int Division,
        IReadOnlyList<Guid> First,
        IReadOnlyList<Guid> Second,
        Scored? Score,
        bool NotPlayed,
        DateOnly? Date,
        TimeOnly? StartTime,
        string? Court);

    private sealed record Scored(int Winner, bool Retired, IReadOnlyList<ScoreSet> Sets);

    private sealed record Marked(int Division, TieMarkPlace Place, Guid[] Group, Guid TeamId, string? MarkedBy, DateTimeOffset MarkedAt);

    /// <returns>
    /// The Divisions; what waits on the Manager; and each scored Game's regulars by id, which the ladder gives only by
    /// name, for Home to tell who played (<see cref="GetPlayerGames"/>).
    /// </returns>
    public static async Task<(IReadOnlyList<LadderDivision> Divisions, LadderAwaiting Awaiting, ILookup<Guid, RegularThen> RegularsThen)> BuildAsync(
        TennisDbContext db, Guid stageId, CancellationToken cancellationToken)
    {
        var stage = await ReadStageAsync(db, stageId, cancellationToken);
        var games = await ReadGamesAsync(db, stageId, stage.Places, cancellationToken);
        var regularsThen = await RegularsThenAsync(db, games, cancellationToken);
        // A closed Stage is as it closed: nothing more is said, and a mark no longer orders it.
        var marks = stage.Format.PlayersSettleTies && stage.Open ? await TieMarksAsync(db, stageId, cancellationToken) : [];
        var ranked = stage.Places
            .GroupBy(p => p.Division)
            .OrderBy(group => group.Key)
            .Select(group => Rank(
                stage, group.Key, [.. group.Select(p => p.Competitor)], [.. games.Where(g => g.Division == group.Key)], marks, regularsThen))
            .ToList();
        var divisions = ranked.Select(r => r.Division).ToList();

        // What waits on the Manager: Games nobody scored or voided, and ties that decide a move.
        // And doubles Teams whose partner leaves at the close, on its ladder and not withdrawn.
        var awaiting = new LadderAwaiting(
            [.. divisions.SelectMany(d => d.Games).Where(g => g.Score is null && !g.NotPlayed).Select(g => g.Id)],
            [.. ranked.SelectMany(r => r.Ties)],
            await PartnerSwaps.LeavingAtCloseAsync(db, stageId, cancellationToken));
        return (divisions, awaiting, regularsThen);
    }

    /// <remarks>
    /// One query, where the places' Players are a collection within a collection: joined at different levels, they
    /// make no cartesian explosion (EF Core's "Single vs. Split Queries"). Said explicitly, as that page advises, so
    /// EF Core doesn't log a warning that it might.
    /// </remarks>
    private static async Task<LadderStage> ReadStageAsync(TennisDbContext db, Guid stageId, CancellationToken cancellationToken) =>
        await db.Stages
            .Where(s => s.Id == stageId)
            .Select(s => new LadderStage(
                s.League.Type,
                s.League.ScoreFormat,
                s.League.StandingsMode,
                s.ClosedAt == null,
                s.Places
                    .OrderBy(p => p.Position)
                    .Select(p => new Placed(
                        p.Division,
                        new LadderCompetitor(
                            p.TeamId,
                            p.Position,
                            p.Team.Members
                                .OrderBy(m => m.JoinedAt)
                                .ThenBy(m => m.PlayerId)
                                .Select(m => new LadderPlayer(m.PlayerId, m.Player.Name))
                                .ToList(),
                            p.Team.WithdrawnAt != null)))
                    .ToList()))
            .AsSingleQuery()
            .SingleAsync(cancellationToken);

    /// <summary>The Stage's Games in ladder order: by Side 1's places, then Side 2's.</summary>
    private static async Task<List<SidedGame>> ReadGamesAsync(
        TennisDbContext db, Guid stageId, IReadOnlyList<Placed> places, CancellationToken cancellationToken)
    {
        var games = await db.Games
            .Where(g => g.StageId == stageId)
            .Select(g => new
            {
                g.Id,
                g.Division,
                // A Side is one Team, or in Foursomes two Players' Teams of one (ADR-0036).
                Sides = g.Sides.Select(s => new { s.Side, s.TeamId }).ToList(),
                Score = g.Score == null ? null : new { g.Score.Winner, g.Score.Retired, g.Score.Sets },
                NotPlayed = g.VoidedAt != null,
                g.Date,
                g.StartTime,
                g.Court,
            })
            .AsSplitQuery()
            .ToListAsync(cancellationToken);

        var positionOf = places.ToDictionary(p => p.Competitor.TeamId, p => p.Competitor.Position);
        IReadOnlyList<Guid> TopFirst(IEnumerable<Guid> teams) => [.. teams.OrderBy(team => positionOf[team])];
        return games
            .Select(g => new SidedGame(
                g.Id,
                g.Division,
                TopFirst(g.Sides.Where(s => s.Side == 1).Select(s => s.TeamId)),
                TopFirst(g.Sides.Where(s => s.Side == 2).Select(s => s.TeamId)),
                g.Score is { } score ? new Scored(score.Winner, score.Retired, score.Sets) : null,
                g.NotPlayed,
                g.Date,
                g.StartTime,
                g.Court))
            .OrderBy(g => positionOf[g.First[0]])
            // In Foursomes Side 1 always has the first place: 1+2, then 1+3, then 1+4.
            .ThenBy(g => g.First.Count > 1 ? positionOf[g.First[1]] : 0)
            .ThenBy(g => positionOf[g.Second[0]])
            .ToList();
    }

    /// <summary>Each scored Game's regulars, by Side: the record kept with its Score, not the Teams as they are now.</summary>
    private static async Task<ILookup<Guid, RegularThen>> RegularsThenAsync(
        TennisDbContext db, IEnumerable<SidedGame> games, CancellationToken cancellationToken)
    {
        var scored = games.Where(g => g.Score is not null).Select(g => g.Id).ToList();
        return (await db.GamesPlayed
                .Where(p => scored.Contains(p.GameId))
                .Select(p => new RegularThen(
                    p.GameId,
                    p.Side,
                    p.ReplacedPlayerId ?? p.PlayerId,
                    p.ReplacedPlayerId == null ? p.Player.Name : p.ReplacedPlayer!.Name))
                .ToListAsync(cancellationToken))
            .ToLookup(p => p.GameId);
    }

    /// <summary>The Players' answers to the Stage's Foursomes ties: who goes up, or down.</summary>
    private static async Task<List<Marked>> TieMarksAsync(TennisDbContext db, Guid stageId, CancellationToken cancellationToken) =>
        await db.TieMarks
            .Where(m => m.StageId == stageId)
            .Select(m => new Marked(m.Division, m.Place, m.Group, m.TeamId, m.MarkedBy == null ? null : m.MarkedBy.Name, m.MarkedAt))
            .ToListAsync(cancellationToken);

    /// <summary>
    /// One Division: its Standings, ordered by the Players' marks where they settle a tie, and the ties still open
    /// that decide a move.
    /// </summary>
    /// <param name="games">Its Games, in ladder order.</param>
    private static (LadderDivision Division, IEnumerable<LadderTie> Ties) Rank(
        LadderStage stage,
        int number,
        IReadOnlyList<LadderCompetitor> competitors,
        IReadOnlyList<SidedGame> games,
        IReadOnlyList<Marked> marks,
        ILookup<Guid, RegularThen> regularsThen)
    {
        var standings = stage.Format.Rank(
            [.. competitors.Select(c => c.TeamId)],
            [
                .. games.Select(g => new DivisionGame(
                    g.First,
                    g.Second,
                    g.Score is { } score ? Standings.ResultOf(stage.ScoreFormat, score.Winner, score.Sets) : null,
                    g.NotPlayed)),
            ],
            stage.StandingsMode ?? StandingsMode.Standard,
            stage.Withdrawn);

        // A tie at a place that moves is the Players' to settle only once every Game is scored: one not
        // played leaves the Division to the Manager.
        var settledByPlayers = stage.Format.PlayersSettleTies && stage.Open && games.All(g => g.Score is not null);
        var (playersTies, up, down) = settledByPlayers ? PlayersTies(standings, number, stage.Divisions, marks) : ([], null, null);
        standings = Standings.OrderByMarks(standings, up, down);

        var division = new LadderDivision(
            number,
            competitors,
            [.. games.Select(g => LadderGameOf(g, stage.ScoreFormat, regularsThen))],
            [
                .. standings.Select(s => new LadderStanding(
                    s.TeamId, s.Rank, s.Played, s.Won, s.Lost, s.GamesFor, s.GamesAgainst, s.Tied,
                    Standings.MoveOf(s, standings, number, stage.Divisions, up, down),
                    s.Points)),
            ],
            playersTies);
        return (division, Standings.OpenTies(standings, number, stage.Divisions, up, down).Select(tie => new LadderTie(number, tie)));
    }

    /// <summary>
    /// The Division's ties at a place that moves, each with the Players' mark, kept only while its tie stands as it was;
    /// and the Teams the marks send up and down.
    /// </summary>
    private static (IReadOnlyList<LadderPlayersTie> Ties, Guid? Up, Guid? Down) PlayersTies(
        IReadOnlyList<Standing> standings, int number, int divisions, IReadOnlyList<Marked> marks)
    {
        var ties = new List<LadderPlayersTie>();
        Guid? up = null, down = null;
        foreach (var place in new[] { TieMarkPlace.Up, TieMarkPlace.Down })
        {
            if (Standings.TiedAt(standings, place, number, divisions) is not { } tied)
            {
                continue;
            }

            var mark = marks.SingleOrDefault(m => m.Division == number && m.Place == place && m.Group.ToHashSet().SetEquals(tied));
            if (mark is not null && place == TieMarkPlace.Up)
            {
                up = mark.TeamId;
            }
            else if (mark is not null)
            {
                down = mark.TeamId;
            }

            ties.Add(new LadderPlayersTie(place, tied, mark is null ? null : new LadderTieMark(mark.TeamId, mark.MarkedBy, mark.MarkedAt)));
        }

        return (ties, up, down);
    }

    private static LadderGame LadderGameOf(SidedGame game, ScoreFormat format, ILookup<Guid, RegularThen> regularsThen)
    {
        IReadOnlyList<string> Side(int side) =>
            [.. regularsThen[game.Id].Where(p => p.Side == side).OrderBy(p => p.Name).ThenBy(p => p.PlayerId).Select(p => p.Name)];
        return new LadderGame(
            game.Id,
            game.First[0],
            game.Second[0],
            game.Score is { } score ? new LadderGameScore(score.Winner, score.Retired, SetScore.Of(format, score.Sets)) : null,
            game.NotPlayed,
            game.First.Count > 1 ? game.First[1] : null,
            game.Second.Count > 1 ? game.Second[1] : null,
            game.Date,
            game.StartTime,
            game.Court,
            regularsThen.Contains(game.Id) ? [Side(1), Side(2)] : null);
    }

    /// <summary>
    /// Places <paramref name="divisions"/> (Team ids, top first, each in
    /// ladder order) on <paramref name="stage"/>'s ladder, and makes each
    /// Division's Games (<see cref="LeagueFormat.GamesIn"/>). For Stage 1 at the
    /// start, and each Stage after a close.
    /// </summary>
    public static void Place(Stage stage, Guid leagueId, LeagueType type, IReadOnlyList<IReadOnlyList<Guid>> divisions)
    {
        var position = 0;
        for (var division = 1; division <= divisions.Count; division++)
        {
            var members = divisions[division - 1];
            foreach (var teamId in members)
            {
                stage.Places.Add(new LadderPlace { LeagueId = leagueId, Position = ++position, Division = division, TeamId = teamId });
            }

            foreach (var (first, second) in LeagueFormat.Of(type).GamesIn(members.Count))
            {
                var game = new Game { Id = Guid.NewGuid(), LeagueId = leagueId, Division = division };
                foreach (var (side, places) in new[] { (1, first), (2, second) })
                {
                    foreach (var place in places)
                    {
                        game.Sides.Add(new GameSide { LeagueId = leagueId, Side = side, TeamId = members[place] });
                    }
                }

                stage.Games.Add(game);
            }
        }
    }
}
