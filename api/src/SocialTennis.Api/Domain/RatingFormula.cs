namespace SocialTennis.Api.Domain;

/// <summary>
/// The numbers a Rating replay works by (<see cref="RatingReplay"/>), as a named set: <see cref="Main"/> for a Club's
/// Rating, <see cref="Social"/> for a Social's own, each changed without moving the other. A Social's ratings are worked
/// out again from its first game each night, so a changed set reaches every past game at the next run.
/// </summary>
/// <remarks>
/// Both sets share <see cref="RatingReplay.Scale"/>, so a number from one compares with a number from the other. A set
/// that needs a scale of its own takes that with it.
/// </remarks>
/// <param name="Start">Where every Rating starts, which is Level 1's start: room to go down.</param>
/// <param name="LevelStep">How far each Level starts above the one below.</param>
/// <param name="K">How fast a Rating moves: a game moves it by less than this times its margin, at most 1 + <paramref name="Margin"/> / 2.</param>
/// <param name="Margin">How much the winner's share of the games counts, past a half: at 2, a whitewash moves twice the narrowest win.</param>
/// <param name="MinGames">How many games a rating is from before a draw goes by it.</param>
public sealed record RatingFormula(int Start, int LevelStep, double K, double Margin, int MinGames)
{
    /// <summary>
    /// A Club's Rating. Its <see cref="LevelStep"/> is one <see cref="RatingReplay.Scale"/>, so a Player one Level up is
    /// expected to win about 10 games in 11, and Levels stay steady.
    /// </summary>
    public static readonly RatingFormula Main = new(Start: 1_000, LevelStep: RatingReplay.Scale, K: 16, Margin: 2, MinGames: 0);

    /// <summary>
    /// A Social's own rating (<see cref="SocialRating"/>): <see cref="Main"/>'s numbers to begin with, until a few weeks
    /// show what's worth changing.
    /// </summary>
    public static readonly RatingFormula Social = new(Start: 1_000, LevelStep: RatingReplay.Scale, K: 16, Margin: 2, MinGames: 10);

    /// <summary>A Level's start, <see cref="Start"/> + <see cref="LevelStep"/> × (Level − 1); <see cref="Start"/> for none.</summary>
    public int StartOf(int? level) => Start + (LevelStep * ((level ?? Player.MinLevel) - Player.MinLevel));

    /// <summary>
    /// A Rating fitted to a Level just given in place of <paramref name="from"/>, only in the change's direction, so a
    /// raise never lowers it and a lowering never lifts it. Raised, or given with none before: below the new Level's
    /// start, lifted to it. Lowered: at or above the next Level's start, brought down to the new Level's start. Otherwise,
    /// and for a Level taken away, as it is.
    /// </summary>
    public double Fit(double rating, int? from, int? to) =>
        to is not { } given || from == given ? rating
        : from is not { } before || given > before ? Math.Max(rating, StartOf(given))
        : rating >= StartOf(given + 1) ? StartOf(given)
        : rating;
}
