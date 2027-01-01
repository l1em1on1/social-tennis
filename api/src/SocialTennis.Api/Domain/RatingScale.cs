namespace SocialTennis.Api.Domain;

/// <summary>
/// Where a Rating starts. A Club's Ratings and a Social's own share it, since one draw can use
/// both (<see cref="SocialRating.MinGamesToDraw"/>).
/// </summary>
public static class RatingScale
{
    /// <summary>A Player one Level up is expected to win about 3 games in 4.</summary>
    public const int LevelStep = 200;

    /// <summary>The middle Level's start, and that of a Player with none.</summary>
    public const int Middle = 1_500;

    private const int MiddleLevel = (Player.MinLevel + Player.MaxLevel) / 2;

    public static int StartOf(int? level) => Middle + (LevelStep * ((level ?? MiddleLevel) - MiddleLevel));
}
