namespace SocialTennis.Api.Domain;

/// <summary>
/// One game of a week's draw (#16, CONTEXT.md Game): a round, a court, and two sides of the draw's places. Stored apart
/// from League Games, which belong to a Stage, a Division and Teams (ADR-0038): a Social Game has no Team and no
/// Substitute, and no Score yet. Its sides name places (<see cref="SocialDrawPlace"/>), so whoever holds a place plays
/// its games.
/// </summary>
public class SocialGame
{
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

    public bool Singles => Side1Second is null;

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
}
