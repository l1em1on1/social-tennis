namespace SocialTennis.Api.Domain;

/// <summary>
/// A Club's Ratings worked out from its results: every game that counts, replayed in date order from each
/// Player's starting point, each one moving both Sides as an Elo rating does. Pure, so it's unit-tested; the nightly job
/// (<c>WorkOutRatingsJob</c>) reads a Club's games and Levels into it, and stores what it gives the Club's members.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Where a Rating starts:</b> at <see cref="Start"/>. A Level given fits it to that Level (<see cref="Fit"/>), so a
/// Player with a Level, or a guest given one on the week, starts at its start, and anyone else, a Player who has left
/// the Club included, stays at <see cref="Start"/>.</item>
/// <item><b>A Level changed</b> fits the Rating at once, only in the change's direction: raised, it lifts a Rating below
/// the new Level's start; lowered, it brings down one at or above the next Level's start. Games after move it from there;
/// games before still count. One given on a date counts before that date's games: they have a date and no time.</item>
/// <item><b>One game</b> moves each Side by <see cref="K"/> × margin × weight × (result − expected). The result is 1 for
/// the winner and 0 for the loser, ½ each for a level score; expected is 1 / (1 + 10^((other − own) / <see cref="Scale"/>)),
/// a Side's Rating being its Players' average; the margin is 1 + 2 × (the winner's share of the games − ½), at least 1,
/// so it's 1 to 2. Both Players of a Side move by its amount, so no game moves a Rating 2 × <see cref="K"/> or more.</item>
/// <item><b>What counts</b> (<see cref="Counts"/>): a game played to its end. A Retirement doesn't, nor a game with no
/// games played, as a Social's scored 0–0. A Walkover takes no Score, so it never comes in.</item>
/// <item><b>A Club's Past results</b> (<see cref="PastGames"/>) are games like any other, in full, each name matched to
/// a Player or to someone the replay doesn't know (<see cref="PastResultNames"/>). A Player's first Level counts from
/// their first past game (<see cref="FirstLevelsBefore"/>).</item>
/// </list>
/// </remarks>
public static class RatingReplay
{
    /// <summary>Where every Rating starts, which is Level 1's start: room to go down.</summary>
    public const int Start = 1_000;

    /// <summary>Elo's scale: a Side this much stronger is expected to win 10 games in 11.</summary>
    public const int Scale = 400;

    /// <summary>
    /// How far each Level starts above the one below: one <see cref="Scale"/>, so a Player one Level up is expected to win
    /// about 10 games in 11, and Levels stay steady.
    /// </summary>
    public const int LevelStep = Scale;

    /// <summary>How fast a Rating moves: a game moves it by less than this times its margin, at most 2.</summary>
    public const double K = 16;

    /// <summary>A League Game counts in full.</summary>
    public const double LeagueGameWeight = 1;

    /// <summary>A Club's Past results count in full, as a League Game does.</summary>
    public const double PastResultWeight = LeagueGameWeight;

    /// <summary>
    /// How much a Social's games count, as its managers set it: in full, as a League Game does; half, a new Social's,
    /// since its games are shorter; or not at all. It keeps its weight after it stops keeping scores, and its scored
    /// games still count by it.
    /// </summary>
    public static double WeightOf(SocialRatingWeight weight) => weight switch
    {
        SocialRatingWeight.Full => LeagueGameWeight,
        SocialRatingWeight.Half => LeagueGameWeight / 2,
        SocialRatingWeight.None => 0,
        _ => throw new ArgumentOutOfRangeException(nameof(weight), weight, "Not a Social's weight."),
    };

    /// <summary>A Level's start, <see cref="Start"/> + <see cref="LevelStep"/> × (Level − 1); <see cref="Start"/> for none.</summary>
    public static int StartOf(int? level) => Start + (LevelStep * ((level ?? Player.MinLevel) - Player.MinLevel));

    /// <summary>
    /// A Rating fitted to a Level just given in place of <paramref name="from"/>, only in the change's direction, so a
    /// raise never lowers it and a lowering never lifts it. Raised, or given with none before: below the new Level's
    /// start, lifted to it. Lowered: at or above the next Level's start, brought down to the new Level's start. Otherwise,
    /// and for a Level taken away, as it is.
    /// </summary>
    public static double Fit(double rating, int? from, int? to) =>
        to is not { } given || from == given ? rating
        : from is not { } before || given > before ? Math.Max(rating, StartOf(given))
        : rating >= StartOf(given + 1) ? StartOf(given)
        : rating;

    /// <summary>A Rating as it's stored and shown: to the nearest whole number, a half away from zero.</summary>
    public static int Stored(double rating) => (int)Math.Round(rating, MidpointRounding.AwayFromZero);

    /// <summary>Whether a game moves Ratings: played to its end, with games played and someone on each Side.</summary>
    public static bool Counts(RatingGame game) =>
        !game.Retired && game.FirstGames + game.SecondGames > 0 && game.First.Count > 0 && game.Second.Count > 0;

    /// <summary>
    /// A Club's Past results as the replay's games, in the order given, each name as <paramref name="names"/> matches it.
    /// Each Side's games are one set's, so more games is a win, and level games a level score.
    /// </summary>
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
    /// <paramref name="levels"/> with each Player's first Level moved back to their first game in
    /// <paramref name="pastGames"/>, if that came before it. A first Level given in the app is dated after the Club's
    /// Past results, but it says how the Player played before it: given on its own date, it would fit away what their
    /// past games did, and their opponents would have met someone at <see cref="Start"/>. Only a Player with Past results
    /// before their first Level is changed, and for them, any of the Club's own games between the two count from it too.
    /// A later Level, and anyone else's, is as given.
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
    /// <paramref name="players"/>' Ratings after every game in <paramref name="games"/> and every Level in
    /// <paramref name="levels"/>, each in date order. Games on one date are played in the order given, and so are Levels
    /// given on one, so the caller gives each date's in a stable order.
    /// </summary>
    /// <remarks>Anyone else in the games (a guest, someone who has left) is replayed too, so the others' Ratings are right.</remarks>
    public static IReadOnlyDictionary<Guid, double> Replay(
        IEnumerable<Guid> players, IEnumerable<RatingGame> games, IEnumerable<RatingLevel> levels)
    {
        var ratings = new Dictionary<Guid, double>();
        double RatingOf(Guid player) => ratings.GetValueOrDefault(player, Start);
        var levelNow = new Dictionary<Guid, int?>();

        // OrderBy is a stable sort: what's on one date stays in the order given.
        var given = new Queue<RatingLevel>(levels.OrderBy(l => l.On ?? DateOnly.MinValue));
        void GiveUpTo(DateOnly date)
        {
            while (given.TryPeek(out var level) && (level.On ?? DateOnly.MinValue) <= date)
            {
                given.Dequeue();
                ratings[level.PlayerId] = Fit(RatingOf(level.PlayerId), levelNow.GetValueOrDefault(level.PlayerId), level.Level);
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

            var move = MoveOf(game, game.First.Average(RatingOf), game.Second.Average(RatingOf));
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

    /// <summary>How far a game moves Side 1, up for a gain; Side 2 moves as far the other way.</summary>
    private static double MoveOf(RatingGame game, double first, double second)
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
        var margin = Math.Max(1, 1 + (2 * (share - 0.5)));
        return K * margin * game.Weight * (result - expected);
    }
}

/// <summary>A game as the Rating replay reads it (<see cref="RatingReplay"/>).</summary>
/// <param name="On">The date it was played, in the Club's calendar.</param>
/// <param name="First">Who played Side 1: Players, and guests by an id of their own.</param>
/// <param name="Second">Who played Side 2.</param>
/// <param name="Winner">1 or 2; 0 for a level score.</param>
/// <param name="FirstGames">The games Side 1 won, a Match Tiebreak as one (<see cref="Standings.GamesOf"/>).</param>
/// <param name="SecondGames">The games Side 2 won.</param>
/// <param name="Retired">It ended early: a Retirement.</param>
/// <param name="Weight">
/// How much it counts: <see cref="RatingReplay.LeagueGameWeight"/>, its Social's (<see cref="RatingReplay.WeightOf"/>), or
/// <see cref="RatingReplay.PastResultWeight"/>.
/// </param>
public sealed record RatingGame(
    DateOnly On, IReadOnlyList<Guid> First, IReadOnlyList<Guid> Second, int Winner, int FirstGames, int SecondGames, bool Retired, double Weight);

/// <summary>
/// A Level a Club's managers gave a Player, or took away, or one a Social's managers gave a guest on a week, as the
/// Rating replay reads it (<see cref="RatingReplay"/>).
/// </summary>
/// <param name="PlayerId">Who it's for: a Player, or a guest by the id their games know them by.</param>
/// <param name="Level">The Level given; none when it was taken away.</param>
/// <param name="On">
/// The date it was given, in the Club's calendar; none for one given before Levels were recorded with their time, or a
/// guest's, which counts as given before every game.
/// </param>
public sealed record RatingLevel(Guid PlayerId, int? Level, DateOnly? On);
