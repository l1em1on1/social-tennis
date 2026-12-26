namespace SocialTennis.Api.Domain;

/// <summary>
/// Its sides name places, so whoever holds a place plays its games, until the round has a score: then its names are
/// kept as they were (<see cref="SocialRoundPlace"/>). Its score is final at once and correctable, with no
/// confirming, which is for League Games (CONTEXT.md, Confirming a Score).
/// </summary>
public class SocialGame
{
    /// <summary>Far more than a round has time for.</summary>
    public const int MaxGames = 99;

    public Guid Id { get; set; }

    public Guid SocialId { get; set; }

    public DateOnly Date { get; set; }

    public SocialDraw Draw { get; set; } = null!;

    public int Round { get; set; }

    /// <summary>From 1. In neighbouring courts and the river, court 1 is the strongest.</summary>
    public int Court { get; set; }

    /// <summary>In doubles, the stronger of its two when the draw was made.</summary>
    public int Side1First { get; set; }

    /// <summary>Null in singles.</summary>
    public int? Side1Second { get; set; }

    public int Side2First { get; set; }

    public int? Side2Second { get; set; }

    /// <summary>Set with <see cref="Side2Games"/>, both or neither.</summary>
    public int? Side1Games { get; set; }

    public int? Side2Games { get; set; }

    /// <summary>When its score was entered, or last corrected.</summary>
    public DateTimeOffset? ScoredAt { get; set; }

    /// <summary>Postgres's xmin: a correction sends the one it was read with (ADR-0018).</summary>
    public uint Version { get; set; }

    public bool Singles => Side1Second is null;

    public bool Scored => Side1Games is not null && Side2Games is not null;

    /// <summary>0 for a level score, and null before it has one.</summary>
    public int? Winner => Scored ? Math.Sign(Side1Games!.Value - Side2Games!.Value) switch { 1 => 1, -1 => 2, _ => 0 } : null;

    /// <summary>Side 1's first.</summary>
    public IEnumerable<int> Places()
    {
        yield return Side1First;
        if (Side1Second is { } second)
        {
            yield return second;
        }

        yield return Side2First;
        if (Side2Second is { } other)
        {
            yield return other;
        }
    }

    public (IReadOnlyList<int> Side1, IReadOnlyList<int> Side2) Sides() =>
        (Side1Second is { } a ? [Side1First, a] : [Side1First], Side2Second is { } b ? [Side2First, b] : [Side2First]);
}
