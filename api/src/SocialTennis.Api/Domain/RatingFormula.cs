namespace SocialTennis.Api.Domain;

/// <summary>
/// Both sets share <see cref="RatingReplay.Scale"/>, so a number from one compares with a number from the other. K is
/// how far a game can move a Rating, before its margin. Margin is how much the winner's share of the games counts, past
/// a half: at 2, a whitewash moves twice the narrowest win.
/// </summary>
public sealed record RatingFormula(int Start, int LevelStep, double K, double Margin)
{
    /// <summary>
    /// Its <see cref="LevelStep"/> is one <see cref="RatingReplay.Scale"/>, so a Player one Level up is expected to win
    /// about 10 games in 11, and Levels stay steady.
    /// </summary>
    public static readonly RatingFormula Main = new(Start: 1_000, LevelStep: RatingReplay.Scale, K: 16, Margin: 2);

    /// <summary>
    /// The same numbers as <see cref="Main"/> to begin with, until a few weeks show what's worth changing.
    /// </summary>
    public static readonly RatingFormula Social = new(Start: 1_000, LevelStep: RatingReplay.Scale, K: 16, Margin: 2);

    public int StartOf(int? level) => Start + (LevelStep * ((level ?? Player.MinLevel) - Player.MinLevel));

    /// <summary>
    /// Only in the change's direction: raised, a Rating below the new Level's start is lifted to it; lowered, one at or
    /// above the next Level's start is brought down to the new Level's start. Otherwise, and for a Level taken away, it
    /// stays.
    /// </summary>
    public double Fit(double rating, int? from, int? to) =>
        to is not { } given || from == given ? rating
        : from is not { } before || given > before ? Math.Max(rating, StartOf(given))
        : rating >= StartOf(given + 1) ? StartOf(given)
        : rating;
}
