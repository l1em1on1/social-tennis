namespace SocialTennis.Api.Domain;

/// <summary>
/// Glicko-2 (<see cref="GlickoPeriod"/>), replayed a date at a time: every game on a date is weighed against the Ratings
/// before it, so their order doesn't matter. Only who won counts, not by how much.
/// A Level only says where a Player starts (<see cref="StartingLevel"/>). It has a date and no time, so it counts before
/// that date's games.
/// </summary>
public static class RatingReplay
{
    public const double LeagueGameWeight = 1;

    /// <summary>In full toward the Social's own rating, whatever the game counts toward the Club's.</summary>
    public const double SocialOwnWeight = 1;

    public const double PastResultWeight = LeagueGameWeight;

    public const double ChallengeWeight = LeagueGameWeight;

    /// <summary>
    /// What a singles game counts toward the doubles Rating, and the other way round, of what it counts toward its own.
    /// On a year of one club's results, ratings that left the other kind out forecast worse.
    /// </summary>
    public const double OtherKindWeight = 0.5;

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

    /// <summary>The same games, weighed for that Rating.</summary>
    public static IEnumerable<RatingGame> Toward(GameKind rating, IEnumerable<RatingGame> games) =>
        games.Select(g => g.Kind == rating ? g : g with { Weight = g.Weight * OtherKindWeight });

    /// <summary>Of that kind alone.</summary>
    public static IReadOnlyDictionary<Guid, (int Count, DateOnly? Last)> ClubHistory(GameKind kind, IEnumerable<RatingGame> games) =>
        CountedAppearances(games.Where(g => g.Kind == kind && g.Weight > 0))
            .GroupBy(p => p.PlayerId)
            .ToDictionary(g => g.Key, g => (g.Count(), (DateOnly?)g.Max(p => p.On)));

    private static IEnumerable<(Guid PlayerId, DateOnly On)> CountedAppearances(IEnumerable<RatingGame> games) =>
        games.Where(Counts).SelectMany(g => g.First.Concat(g.Second).Select(id => (id, g.On)));

    /// <summary>Each Side's games are one set's, so more games is a win, and level games a level score.</summary>
    public static RatingGame PastGame(PastResult r, PastResultNames names) =>
        new(
            r.PlayedOn,
            [.. r.Home.Select(names.IdOf)],
            [.. r.Away.Select(names.IdOf)],
            r.HomeGames > r.AwayGames ? 1 : r.AwayGames > r.HomeGames ? 2 : 0,
            r.HomeGames,
            r.AwayGames,
            Retired: false,
            PastResultWeight);

    /// <summary>
    /// Anyone else in the games, a guest or someone who has left, is replayed too, so the others' Ratings are right.
    /// Levels on one date come in the order they were given.
    /// </summary>
    public static IReadOnlyDictionary<Guid, double> Replay(
        IEnumerable<Guid> players, IEnumerable<RatingGame> games, IEnumerable<RatingLevel> levels)
    {
        var dates = games.Where(g => Counts(g) && g.Weight > 0).GroupBy(g => g.On).OrderBy(d => d.Key).ToList();
        var firstGames = CountedAppearances(dates.SelectMany(d => d)).GroupBy(p => p.PlayerId).ToDictionary(p => p.Key, p => p.Min(g => g.On));
        var given = levels.ToLookup(l => l.PlayerId);
        var ratings = new Dictionary<Guid, Glicko>();
        Glicko RatingOf(Guid player) => ratings.TryGetValue(player, out var rating)
            ? rating
            : Glicko.StartingAt(RatingScale.StartOf(
                StartingLevel(given[player], firstGames.TryGetValue(player, out var first) ? first : null)));

        foreach (var date in dates)
        {
            var results = date.SelectMany(game => ResultsOf(game, RatingOf)).ToLookup(r => r.PlayerId, r => r.Result);
            var played = results.ToDictionary(r => r.Key, r => GlickoPeriod.Played(RatingOf(r.Key), [.. r]));
            foreach (var away in ratings.Keys.Where(player => !played.ContainsKey(player)).ToList())
            {
                ratings[away] = GlickoPeriod.Away(ratings[away]);
            }

            foreach (var (player, rating) in played)
            {
                ratings[player] = rating;
            }
        }

        return players.ToDictionary(player => player, player => RatingOf(player).Rating);
    }

    /// <summary>
    /// The one they had at their first game, or else the first given since. Their results move the Rating from there,
    /// and a later Level doesn't. One put right, or taken away, the same day never counts.
    /// </summary>
    private static int? StartingLevel(IEnumerable<RatingLevel> own, DateOnly? firstGame)
    {
        var given = own.OrderBy(l => l.On ?? DateOnly.MinValue).GroupBy(l => l.On).Select(date => date.Last()).ToList();
        return firstGame is not { } on
            ? given.LastOrDefault()?.Level
            : given.LastOrDefault(l => (l.On ?? DateOnly.MinValue) <= on)?.Level
                ?? given.FirstOrDefault(l => l.On > on && l.Level is not null)?.Level;
    }

    private static IEnumerable<(Guid PlayerId, GlickoResult Result)> ResultsOf(RatingGame game, Func<Guid, Glicko> ratingOf)
    {
        var first = GlickoSide.Of([.. game.First.Select(ratingOf)]);
        var second = GlickoSide.Of([.. game.Second.Select(ratingOf)]);
        var score = game.Winner switch { 1 => 1.0, 2 => 0.0, _ => 0.5 };
        return game.First.Select(player => (player, new GlickoResult(first, second, 1.0 / game.First.Count, score, game.Weight)))
            .Concat(game.Second.Select(player => (player, new GlickoResult(second, first, 1.0 / game.Second.Count, 1 - score, game.Weight))));
    }
}

/// <summary>
/// Guests are Players with an id of their own. Winner is 0 for a level score. A Match Tiebreak is one game
/// (<see cref="Standings.GamesOf"/>).
/// </summary>
public sealed record RatingGame(
    DateOnly On, IReadOnlyList<Guid> First, IReadOnlyList<Guid> Second, int Winner, int FirstGames, int SecondGames, bool Retired, double Weight)
{
    /// <summary>By how many played, wherever it was.</summary>
    public GameKind Kind => First.Count == 1 && Second.Count == 1 ? GameKind.Singles : GameKind.Doubles;
}

/// <summary>
/// PlayerId may be a guest's, by the id their games know them by. Level is null when it was taken away. On is null for
/// one that counts as given before every game.
/// </summary>
public sealed record RatingLevel(Guid PlayerId, int? Level, DateOnly? On);
