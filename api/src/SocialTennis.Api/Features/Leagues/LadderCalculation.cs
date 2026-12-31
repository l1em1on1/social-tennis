using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>Works out a ladder from what <see cref="StageLadder"/> read, with no database or clock.</summary>
public static class LadderCalculation
{
    public sealed record PlacedStage(Guid Id, LeagueType Type, ScoreFormat ScoreFormat, StandingsMode? StandingsMode, bool Open, List<PlacedTeam> Places)
    {
        public LeagueFormat Format { get; } = LeagueFormat.Of(Type);

        public int Divisions { get; } = Places.Select(p => p.Division).Distinct().Count();

        /// <summary>A closed Stage is as it closed: nothing more is said, and a mark no longer orders it.</summary>
        public bool PlayersSettleTies => Format.PlayersSettleTies && Open;

        /// <summary>Their Games not played don't count against their opponents.</summary>
        public IReadOnlySet<Guid> Withdrawn { get; } = Places.Where(p => p.Competitor.Withdrawn).Select(p => p.Competitor.TeamId).ToHashSet();
    }

    public sealed record PlacedTeam(int Division, LadderCompetitor Competitor);

    public sealed record PlacedGame(
        Guid Id,
        int Division,
        IReadOnlyList<SideTeam> Sides,
        EnteredScore? Score,
        bool NotPlayed,
        DateOnly? Date,
        TimeOnly? StartTime,
        string? Court);

    public sealed record SideTeam(int Side, Guid TeamId);

    public sealed record EnteredScore(int Winner, bool Retired, IReadOnlyList<ScoreSet> Sets, ScoreConfirmation? Confirmation);

    /// <summary>The Group is every Team that was level there when it was marked.</summary>
    public sealed record PlayersMark(int Division, TieMarkPlace Place, Guid[] Group, Guid TeamId, string? MarkedBy, DateTimeOffset MarkedAt);

    private sealed record SidedGame(PlacedGame Game, IReadOnlyList<Guid> First, IReadOnlyList<Guid> Second, ScoreConfirmationStatus? Confirmation);

    public static StageLadder.Ladder Of(
        PlacedStage stage,
        IReadOnlyList<PlacedGame> games,
        IReadOnlyList<PlayersMark> marks,
        ILookup<Guid, StageLadder.RegularThen> regularsThen,
        IReadOnlyList<Guid> partnersLeaving,
        DateTimeOffset now)
    {
        var sided = Sided(stage, games, now);
        var ranked = stage.Places
            .GroupBy(p => p.Division)
            .OrderBy(group => group.Key)
            .Select(group => Rank(
                stage, group.Key, [.. group.Select(p => p.Competitor)], [.. sided.Where(g => g.Game.Division == group.Key)], marks, regularsThen))
            .ToList();
        var divisions = ranked.Select(r => r.Division).ToList();

        var awaiting = new LadderAwaiting(
            [.. divisions.SelectMany(d => d.Games).Where(g => g.Score is null && !g.NotPlayed).Select(g => g.Id)],
            [.. ranked.SelectMany(r => r.Ties)],
            partnersLeaving,
            [.. divisions.SelectMany(d => d.Games).Where(g => g.Score?.Confirmation is ScoreConfirmationStatus.Queried).Select(g => g.Id)]);
        return new StageLadder.Ladder(divisions, awaiting, regularsThen);
    }

    /// <summary>In ladder order, each Side from its top.</summary>
    private static IReadOnlyList<SidedGame> Sided(PlacedStage stage, IReadOnlyList<PlacedGame> games, DateTimeOffset now)
    {
        var positions = stage.Places.ToDictionary(p => p.Competitor.TeamId, p => p.Competitor.Position);
        IReadOnlyList<Guid> TopFirst(PlacedGame game, int side) =>
            [.. game.Sides.Where(s => s.Side == side).Select(s => s.TeamId).OrderBy(team => positions[team])];
        return
        [
            .. games
                .Select(g => new SidedGame(g, TopFirst(g, 1), TopFirst(g, 2), g.Score?.Confirmation?.StatusAt(now, stageClosed: !stage.Open)))
                .OrderBy(g => positions[g.First[0]])
                // In Foursomes Side 1 always has the first place: 1+2, then 1+3, then 1+4.
                .ThenBy(g => g.First.Count > 1 ? positions[g.First[1]] : 0)
                .ThenBy(g => positions[g.Second[0]]),
        ];
    }

    private static (LadderDivision Division, IEnumerable<LadderTie> Ties) Rank(
        PlacedStage stage,
        int number,
        IReadOnlyList<LadderCompetitor> competitors,
        IReadOnlyList<SidedGame> games,
        IReadOnlyList<PlayersMark> marks,
        ILookup<Guid, StageLadder.RegularThen> regularsThen)
    {
        var standings = stage.Format.Rank(
            [.. competitors.Select(c => c.TeamId)],
            [
                .. games.Select(g => new DivisionGame(
                    g.First,
                    g.Second,
                    g.Game.Score is { } score ? Standings.ResultOf(stage.ScoreFormat, score.Winner, score.Sets) : null,
                    g.Game.NotPlayed)),
            ],
            stage.StandingsMode ?? StandingsMode.Standard,
            stage.Withdrawn);

        // One Game not played leaves the Division to the Manager.
        var settledByPlayers = stage.PlayersSettleTies && games.All(g => g.Game.Score is not null);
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

    /// <summary>A mark is kept only while its tie stands as it was.</summary>
    private static (IReadOnlyList<LadderPlayersTie> Ties, Guid? Up, Guid? Down) PlayersTies(
        IReadOnlyList<Standing> standings, int number, int divisions, IReadOnlyList<PlayersMark> marks)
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

    private static LadderGame LadderGameOf(SidedGame sided, ScoreFormat format, ILookup<Guid, StageLadder.RegularThen> regularsThen)
    {
        var (game, first, second, confirmation) = sided;
        IReadOnlyList<string> Side(int side) => [.. regularsThen[game.Id].Where(p => p.Side == side).Select(p => p.Name)];
        return new LadderGame(
            game.Id,
            first[0],
            second[0],
            game.Score is { } score ? new LadderGameScore(score.Winner, score.Retired, SetScore.Of(format, score.Sets), confirmation, score.Confirmation?.AskedSide) : null,
            game.NotPlayed,
            first.Count > 1 ? first[1] : null,
            second.Count > 1 ? second[1] : null,
            game.Date,
            game.StartTime,
            game.Court,
            regularsThen.Contains(game.Id) ? [Side(1), Side(2)] : null);
    }
}
