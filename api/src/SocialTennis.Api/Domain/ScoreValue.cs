namespace SocialTennis.Api.Domain;

/// <summary>
/// Properties rather than a constructor: EF Core can't bind a complex collection to a constructor parameter.
/// </summary>
public sealed record ScoreValue
{
    public DateOnly PlayedOn { get; init; }

    public List<ScoreSet> Sets { get; init; } = [];

    public int Winner { get; init; }

    public bool Retired { get; init; }

    /// <summary>The record's own equality would compare the Sets by reference.</summary>
    public bool IsSameAs(ScoreValue other) =>
        PlayedOn == other.PlayedOn && Winner == other.Winner && Retired == other.Retired && Sets.SequenceEqual(other.Sets);

    public static ScoreValue Of(Score score) =>
        new() { PlayedOn = score.PlayedOn, Sets = [.. score.Sets], Winner = score.Winner, Retired = score.Retired };
}
