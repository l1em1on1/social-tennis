using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>
/// Order: matches won, or points in <see cref="StandingsMode.BonusPoints"/>, then games difference, then head-to-head:
/// the Game between two tied Teams, or among three or more the wins in the Games between them, again for any still
/// tied. What's left tied is the Manager's to decide (CONTEXT.md, Standings).
/// A Game with no Score, or not played, gives neither Side a point, and keeps both from the one for playing every Game.
/// </summary>
public static class Standings
{
    /// <summary>A Match Tiebreak is one game to its winner, and an unfinished one counts nothing.</summary>
    public static (int First, int Second) GamesOf(ScoreFormat format, IReadOnlyList<ScoreSet> sets)
    {
        var (first, second) = (0, 0);
        for (var index = 0; index < sets.Count; index++)
        {
            var set = sets[index];
            if (!format.IsMatchTiebreak(index))
            {
                first += set.First;
                second += set.Second;
            }
            else if (Math.Max(set.First, set.Second) >= ScoreRules.MatchTiebreakPoints && Math.Abs(set.First - set.Second) >= 2)
            {
                first += set.First > set.Second ? 1 : 0;
                second += set.Second > set.First ? 1 : 0;
            }
        }

        return (first, second);
    }

    public static StandingsResult ResultOf(ScoreFormat format, int winner, IReadOnlyList<ScoreSet> sets)
    {
        var (first, second) = GamesOf(format, sets);
        return new StandingsResult(winner, first, second);
    }

    /// <summary>
    /// Teams come in ladder order, and those still tied share a rank in it. A Game not played against a withdrawn Team
    /// doesn't cost its opponent the bonus point for playing them all.
    /// </summary>
    public static IReadOnlyList<Standing> Rank(
        IReadOnlyList<Guid> teams,
        IReadOnlyList<StandingsGame> games,
        StandingsMode mode = StandingsMode.Standard,
        IReadOnlySet<Guid>? withdrawn = null)
    {
        var rows = teams.ToDictionary(team => team, team => new Tally());
        foreach (var game in games)
        {
            if (!(game.NotPlayed && withdrawn?.Contains(game.SecondTeamId) == true))
            {
                rows[game.FirstTeamId].Games++;
            }

            if (!(game.NotPlayed && withdrawn?.Contains(game.FirstTeamId) == true))
            {
                rows[game.SecondTeamId].Games++;
            }
            if (game.Result is not { } result)
            {
                continue;
            }

            var (winner, loser) = result.Winner == 1 ? (game.FirstTeamId, game.SecondTeamId) : (game.SecondTeamId, game.FirstTeamId);
            rows[winner].Won++;
            rows[loser].Lost++;
            rows[game.FirstTeamId].GamesFor += result.FirstGames;
            rows[game.FirstTeamId].GamesAgainst += result.SecondGames;
            rows[game.SecondTeamId].GamesFor += result.SecondGames;
            rows[game.SecondTeamId].GamesAgainst += result.FirstGames;
        }

        var ladderOrder = teams.Select((team, index) => (team, index)).ToDictionary(pair => pair.team, pair => pair.index);
        int? PointsOf(Guid team) => mode == StandingsMode.BonusPoints ? rows[team].Points : null;
        var groups = teams
            .GroupBy(team => (First: PointsOf(team) ?? rows[team].Won, Difference: rows[team].GamesFor - rows[team].GamesAgainst))
            .OrderByDescending(group => group.Key.First)
            .ThenByDescending(group => group.Key.Difference)
            .SelectMany(group => HeadToHead([.. group], games))
            .ToList();

        var standings = new List<Standing>();
        foreach (var group in groups)
        {
            var rank = standings.Count + 1;
            standings.AddRange(group
                .OrderBy(team => ladderOrder[team])
                .Select(team => new Standing(
                    team, rank, rows[team].Played, rows[team].Won, rows[team].Lost, rows[team].GamesFor, rows[team].GamesAgainst, group.Count > 1, PointsOf(team))));
        }

        return standings;
    }

    /// <summary>
    /// Null when that place is tied, for the Manager to decide, and before a Game in the Division has a Score. Up and
    /// Down are the Players' marks on a Foursomes tie, already checked to be for the tie as it stands.
    /// </summary>
    public static StandingMove? MoveOf(
        Standing standing, IReadOnlyList<Standing> division, int number, int divisions, Guid? up = null, Guid? down = null)
    {
        if (division.All(row => row.Played == 0))
        {
            return null;
        }

        // A tie for first or last decides who moves; a tie spanning both does both.
        var movesUp = standing.Rank == 1 && number > 1;
        var movesDown = standing.Rank == division.Max(row => row.Rank) && number < divisions;
        if (!movesUp && !movesDown)
        {
            return StandingMove.Stays;
        }

        if (!standing.Tied)
        {
            return movesUp ? StandingMove.Up : StandingMove.Down;
        }

        // A tie: each place it decides moves only the one the Players marked for it.
        if (movesUp && up == standing.TeamId)
        {
            return StandingMove.Up;
        }

        if (movesDown && down == standing.TeamId)
        {
            return StandingMove.Down;
        }

        return (!movesUp || up is not null) && (!movesDown || down is not null) ? StandingMove.Stays : null;
    }

    /// <summary>
    /// Teams sharing a place that moves. A Division where nothing was played is one such tie of all its Teams. A tie
    /// the Players marked for every place it decides no longer waits.
    /// </summary>
    public static IReadOnlyList<IReadOnlyList<Guid>> OpenTies(
        IReadOnlyList<Standing> division, int number, int divisions, Guid? up = null, Guid? down = null)
    {
        var last = division.Max(row => row.Rank);
        return
        [
            .. division
                .Where(row => row.Tied && ((row.Rank == 1 && number > 1) || (row.Rank == last && number < divisions)))
                .GroupBy(row => row.Rank)
                .Where(group => !((group.Key != 1 || number == 1 || up is not null) && (group.Key != last || number == divisions || down is not null)))
                .Select(group => (IReadOnlyList<Guid>)[.. group.Select(row => row.TeamId)]),
        ];
    }

    /// <summary>Ranks stay shared, so the Manager can still order the tie at the close.</summary>
    public static IReadOnlyList<Standing> OrderByMarks(IReadOnlyList<Standing> division, Guid? up, Guid? down)
    {
        int Order(Standing row) => row.TeamId == up ? 0 : row.TeamId == down ? 2 : 1;
        return [.. division.Select((row, index) => (row, index)).OrderBy(pair => pair.row.Rank).ThenBy(pair => Order(pair.row)).ThenBy(pair => pair.index).Select(pair => pair.row)];
    }

    /// <summary>
    /// First, in any Division but the top, or last, in any but the bottom. Null if one Team holds it alone.
    /// </summary>
    public static IReadOnlyList<Guid>? TiedAt(IReadOnlyList<Standing> division, TieMarkPlace place, int number, int divisions)
    {
        if (place == TieMarkPlace.Up ? number == 1 : number == divisions)
        {
            return null;
        }

        var rank = place == TieMarkPlace.Up ? 1 : division.Max(row => row.Rank);
        var tied = division.Where(row => row.Rank == rank).Select(row => row.TeamId).ToList();
        return tied.Count > 1 ? tied : null;
    }

    /// <summary>
    /// By the games their Side won in each of their Games. Nothing else separates Players level on games: they settle
    /// it themselves, so they share a rank. A Game not played leaves the Division's moves to the Manager: every Player
    /// shares first.
    /// </summary>
    public static IReadOnlyList<Standing> RankFoursomes(IReadOnlyList<Guid> players, IReadOnlyList<DivisionGame> games)
    {
        var rows = players.ToDictionary(player => player, _ => new Tally());
        foreach (var game in games)
        {
            if (game.Result is not { } result)
            {
                continue;
            }

            foreach (var (side, pair) in new[] { (1, game.First), (2, game.Second) })
            {
                var (banked, conceded) = side == 1 ? (result.FirstGames, result.SecondGames) : (result.SecondGames, result.FirstGames);
                foreach (var player in pair)
                {
                    rows[player].GamesFor += banked;
                    rows[player].GamesAgainst += conceded;
                    if (result.Winner == side)
                    {
                        rows[player].Won++;
                    }
                    else
                    {
                        rows[player].Lost++;
                    }
                }
            }
        }

        var managerDecides = games.Any(game => game.NotPlayed);
        var ladderOrder = players.Select((player, index) => (player, index)).ToDictionary(pair => pair.player, pair => pair.index);
        var groups = players
            .GroupBy(player => managerDecides ? 0 : rows[player].GamesFor)
            .OrderByDescending(group => group.Key)
            .Select(group => group.ToList())
            .ToList();
        var standings = new List<Standing>();
        foreach (var group in groups)
        {
            var rank = standings.Count + 1;
            standings.AddRange(group
                // A Division the Manager orders still lists the most games first; Players level on games, in ladder order.
                .OrderByDescending(player => rows[player].GamesFor)
                .ThenBy(player => ladderOrder[player])
                .Select(player => new Standing(
                    player, rank, rows[player].Played, rows[player].Won, rows[player].Lost, rows[player].GamesFor, rows[player].GamesAgainst, group.Count > 1)));
        }

        return standings;
    }

    private static IEnumerable<List<Guid>> HeadToHead(List<Guid> group, IReadOnlyList<StandingsGame> games)
    {
        if (group.Count == 1)
        {
            yield return group;
            yield break;
        }

        var wins = group.ToDictionary(team => team, _ => 0);
        foreach (var game in games)
        {
            if (game.Result is { } result && wins.ContainsKey(game.FirstTeamId) && wins.ContainsKey(game.SecondTeamId))
            {
                wins[result.Winner == 1 ? game.FirstTeamId : game.SecondTeamId]++;
            }
        }

        var split = group.GroupBy(team => wins[team]).OrderByDescending(byWins => byWins.Key).Select(byWins => byWins.ToList()).ToList();
        if (split.Count == 1)
        {
            // Nothing between them decides it: the Manager does.
            yield return group;
            yield break;
        }

        foreach (var part in split)
        {
            foreach (var resolved in HeadToHead(part, games))
            {
                yield return resolved;
            }
        }
    }

    private sealed class Tally
    {
        public int Games { get; set; }

        public int Won { get; set; }

        public int Lost { get; set; }

        public int Played => Won + Lost;

        /// <summary>A point a win, a point a match played, and one more for playing them all.</summary>
        public int Points => Won + Played + (Games > 0 && Played == Games ? 1 : 0);

        public int GamesFor { get; set; }

        public int GamesAgainst { get; set; }
    }
}

/// <summary>Null Result for no Score.</summary>
public sealed record StandingsGame(Guid FirstTeamId, Guid SecondTeamId, StandingsResult? Result, bool NotPlayed = false);

/// <summary>A Side is one Team, or in Foursomes two.</summary>
public sealed record DivisionGame(IReadOnlyList<Guid> First, IReadOnlyList<Guid> Second, StandingsResult? Result, bool NotPlayed);

public sealed record StandingsResult(int Winner, int FirstGames, int SecondGames);

/// <summary>Teams the tie-breaks don't separate share a Rank. Points is null in Standard.</summary>
public sealed record Standing(Guid TeamId, int Rank, int Played, int Won, int Lost, int GamesFor, int GamesAgainst, bool Tied, int? Points = null);

[JsonConverter(typeof(JsonStringEnumConverter<StandingMove>))]
public enum StandingMove
{
    Up = 1,
    Down = 2,
    Stays = 3,
}
