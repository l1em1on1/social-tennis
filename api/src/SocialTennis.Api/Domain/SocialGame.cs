namespace SocialTennis.Api.Domain;

/// <summary>
/// One game of a week's draw (#16, CONTEXT.md Game): a round, a court, and two sides of the draw's places. Stored apart
/// from League Games, which belong to a Stage, a Division and Teams (ADR-0038): a Social Game has no Team and no
/// Substitute. Its sides name places (<see cref="SocialDrawPlace"/>), so whoever holds a place plays its games, until
/// the round has a score: then its names are kept as they were (<see cref="SocialRoundPlace"/>).
/// </summary>
/// <remarks>
/// <b>Its score,</b> where the week keeps scores (#16, PR 7), is the games each side won ("6–4"): entered by anyone in
/// the game or the week's manager, final at once and correctable, with no agreement protocol (ADR-0008 is for League
/// Games). A level score is allowed, except in the river, where the winners go up a court.
/// </remarks>
public class SocialGame
{
    /// <summary>The most games a side can win in one game: far more than a round has time for.</summary>
    public const int MaxGames = 99;

    public Guid Id { get; set; }

    public Guid SocialId { get; set; }

    public DateOnly Date { get; set; }

    public SocialDraw Draw { get; set; } = null!;

    /// <summary>From 1.</summary>
    public int Round { get; set; }

    /// <summary>From 1: in neighbouring courts and the river, court 1 is the strongest.</summary>
    public int Court { get; set; }

    /// <summary>Side 1's first place: in doubles, the stronger of its two when the draw was made.</summary>
    public int Side1First { get; set; }

    /// <summary>Side 1's partner place; none in singles.</summary>
    public int? Side1Second { get; set; }

    public int Side2First { get; set; }

    public int? Side2Second { get; set; }

    /// <summary>The games side 1 won; none until it has a score. Set with <see cref="Side2Games"/>, both or neither.</summary>
    public int? Side1Games { get; set; }

    public int? Side2Games { get; set; }

    /// <summary>When its score was entered, or last corrected.</summary>
    public DateTimeOffset? ScoredAt { get; set; }

    /// <summary>The row's version (Postgres <c>xmin</c>): a correction sends the one it was read with (ADR-0018).</summary>
    public uint Version { get; set; }

    public bool Singles => Side1Second is null;

    public bool Scored => Side1Games is not null && Side2Games is not null;

    /// <summary>The side that won, 1 or 2; 0 for a level score, and none before it has one.</summary>
    public int? Winner => Scored ? Math.Sign(Side1Games!.Value - Side2Games!.Value) switch { 1 => 1, -1 => 2, _ => 0 } : null;

    /// <summary>Its places, side 1 first.</summary>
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

    /// <summary>Side 1's places, then side 2's.</summary>
    public (IReadOnlyList<int> Side1, IReadOnlyList<int> Side2) Sides() =>
        (Side1Second is { } a ? [Side1First, a] : [Side1First], Side2Second is { } b ? [Side2First, b] : [Side2First]);
}
