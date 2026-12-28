namespace SocialTennis.Api.Domain;

/// <summary>
/// An Elo rating, replayed in date order. A game moves each Side by K × margin × weight × (result − expected), where
/// expected is 1 / (1 + 10^((other − own) / <see cref="Scale"/>)), a Side's Rating is its Players' average, and the
/// margin is 1 + <see cref="RatingFormula.Margin"/> × (the winner's share of the games − ½), at least 1. Both Players
/// of a Side move by its amount.
/// A Level given fits the Rating at once (<see cref="RatingFormula.Fit"/>). It has a date and no time, so it counts
/// before that date's games.
/// </summary>
public static class RatingReplay
{
    /// <summary>Elo's scale: a Side this much stronger is expected to win 10 games in 11.</summary>
    public const int Scale = 400;

    public const double LeagueGameWeight = 1;

    /// <summary>In full toward the Social's own rating, whatever the game counts toward the Club's.</summary>
    public const double SocialOwnWeight = 1;

    public const double PastResultWeight = LeagueGameWeight;

    /// <summary>
    /// Half is a new Social's, since its games are shorter. A Social keeps its weight after it stops keeping scores,
    /// and its scored games still count by it.
    /// </summary>
    public static double WeightOf(SocialRatingWeight weight) => weight switch
    {
        SocialRatingWeight.Full => LeagueGameWeight,
        SocialRatingWeight.Half => LeagueGameWeight / 2,
        SocialRatingWeight.None => 0,
        _ => throw new ArgumentOutOfRangeException(nameof(weight), weight, "Not a Social's weight."),
    };

    /// <summary>A half goes away from zero.</summary>
    public static int Stored(double rating) => (int)Math.Round(rating, MidpointRounding.AwayFromZero);

    /// <summary>
    /// Not a Retirement, nor a game with no games played, as a Social's scored 0–0. A Walkover takes no Score, so it
    /// never comes in.
    /// </summary>
    public static bool Counts(RatingGame game) =>
        !game.Retired && game.FirstGames + game.SecondGames > 0 && game.First.Count > 0 && game.Second.Count > 0;

    public static IReadOnlyDictionary<Guid, int> GamesCounted(IEnumerable<RatingGame> games) =>
        CountedAppearances(games).CountBy(p => p.PlayerId).ToDictionary();

    public static IReadOnlyDictionary<Guid, (int Count, DateOnly? Last)> ClubHistory(IEnumerable<RatingGame> games) =>
        CountedAppearances(games.Where(g => g.Weight > 0))
            .GroupBy(p => p.PlayerId)
            .ToDictionary(g => g.Key, g => (g.Count(), (DateOnly?)g.Max(p => p.On)));

    private static IEnumerable<(Guid PlayerId, DateOnly On)> CountedAppearances(IEnumerable<RatingGame> games) =>
        games.Where(Counts).SelectMany(g => g.First.Concat(g.Second).Select(id => (id, g.On)));

    /// <summary>Each Side's games are one set's, so more games is a win, and level games a level score.</summary>
    public static IEnumerable<RatingGame> PastGames(IEnumerable<PastResult> results, PastResultNames names) =>
        results.Select(r => new RatingGame(
            r.PlayedOn,
            [.. r.Home.Select(names.IdOf)],
            [.. r.Away.Select(names.IdOf)],
            r.HomeGames > r.AwayGames ? 1 : r.AwayGames > r.HomeGames ? 2 : 0,
            r.HomeGames,
            r.AwayGames,
            Retired: false,
            PastResultWeight));

    /// <summary>
    /// Moves each Player's first Level back to their first past game, if that came before it. A first Level says how
    /// the Player played before it: given on its own date, it would fit away what their past games did, and their
    /// opponents would have met someone at <see cref="RatingFormula.Start"/>.
    /// </summary>
    public static IEnumerable<RatingLevel> FirstLevelsBefore(IEnumerable<RatingLevel> levels, IEnumerable<RatingGame> pastGames)
    {
        var firstPast = pastGames
            .SelectMany(g => g.First.Concat(g.Second).Select(player => (player, g.On)))
            .GroupBy(p => p.player)
            .ToDictionary(p => p.Key, p => p.Min(g => g.On));
        var seen = new HashSet<Guid>();
        foreach (var level in levels)
        {
            var first = seen.Add(level.PlayerId);
            yield return first && firstPast.TryGetValue(level.PlayerId, out var on) && level.On > on ? level with { On = on } : level;
        }
    }

    /// <summary>
    /// Games on one date are played in the order given, and so are Levels, so give each date's in a stable order.
    /// Anyone else in the games, a guest or someone who has left, is replayed too, so the others' Ratings are right.
    /// </summary>
    public static IReadOnlyDictionary<Guid, double> Replay(
        RatingFormula formula, IEnumerable<Guid> players, IEnumerable<RatingGame> games, IEnumerable<RatingLevel> levels)
    {
        var ratings = new Dictionary<Guid, double>();
        double RatingOf(Guid player) => ratings.GetValueOrDefault(player, formula.Start);
        var levelNow = new Dictionary<Guid, int?>();

        // A stable sort: what's on one date stays in the order given.
        var given = new Queue<RatingLevel>(levels.OrderBy(l => l.On ?? DateOnly.MinValue));
        void GiveUpTo(DateOnly date)
        {
            while (given.TryPeek(out var level) && (level.On ?? DateOnly.MinValue) <= date)
            {
                given.Dequeue();
                ratings[level.PlayerId] = formula.Fit(RatingOf(level.PlayerId), levelNow.GetValueOrDefault(level.PlayerId), level.Level);
                levelNow[level.PlayerId] = level.Level;
            }
        }

        foreach (var game in games.OrderBy(g => g.On))
        {
            GiveUpTo(game.On);
            if (!Counts(game))
            {
                continue;
            }

            var move = MoveOf(formula, game, game.First.Average(RatingOf), game.Second.Average(RatingOf));
            foreach (var player in game.First)
            {
                ratings[player] = RatingOf(player) + move;
            }

            foreach (var player in game.Second)
            {
                ratings[player] = RatingOf(player) - move;
            }
        }

        GiveUpTo(DateOnly.MaxValue);
        return players.ToDictionary(player => player, RatingOf);
    }

    /// <summary>Up for a gain. Side 2 moves as far the other way.</summary>
    private static double MoveOf(RatingFormula formula, RatingGame game, double first, double second)
    {
        var expected = 1 / (1 + Math.Pow(10, (second - first) / Scale));
        double games = game.FirstGames + game.SecondGames;
        // The winner's share of the games: a level score has no winner, so a half.
        var (result, share) = game.Winner switch
        {
            1 => (1.0, game.FirstGames / games),
            2 => (0.0, game.SecondGames / games),
            _ => (0.5, 0.5),
        };
        // A win on Sets with fewer games than the loser is the narrowest margin there is.
        var margin = Math.Max(1, 1 + (formula.Margin * (share - 0.5)));
        return formula.K * margin * game.Weight * (result - expected);
    }
}

/// <summary>
/// Guests are Players with an id of their own. Winner is 0 for a level score. A Match Tiebreak is one game
/// (<see cref="Standings.GamesOf"/>).
/// </summary>
public sealed record RatingGame(
    DateOnly On, IReadOnlyList<Guid> First, IReadOnlyList<Guid> Second, int Winner, int FirstGames, int SecondGames, bool Retired, double Weight);

/// <summary>
/// PlayerId may be a guest's, by the id their games know them by. Level is null when it was taken away. On is null for
/// one that counts as given before every game.
/// </summary>
public sealed record RatingLevel(Guid PlayerId, int? Level, DateOnly? On);
