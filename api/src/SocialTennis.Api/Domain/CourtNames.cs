namespace SocialTennis.Api.Domain;

/// <summary>
/// The names a Social's managers give its courts (the owner, 2026-12-03, #120), court 1's first, so members know where
/// to go: the usual ones on the <see cref="Social"/>, which a week can change for itself (<see cref="SocialSession"/>).
/// They name the draw's courts by number: court 1 has the strongest games, and a singles court comes after the
/// doubles. A court with no name has an empty one, and the screens call it "Court 2".
/// </summary>
/// <remarks>A value: two are equal when they name the same courts the same, so a week's settings compare by them.</remarks>
public sealed record CourtNames
{
    /// <summary>A court's name at most: as long as a League Game's court (<see cref="Game.CourtMaxLength"/>).</summary>
    public const int MaxLength = Game.CourtMaxLength;

    public static readonly CourtNames None = new([]);

    private CourtNames(IReadOnlyList<string> names) => Names = names;

    /// <summary>Court 1's first, each trimmed, an unnamed one empty, and none unnamed at the end.</summary>
    public IReadOnlyList<string> Names { get; }

    /// <summary>The names as given, or as stored: each trimmed, a missing one unnamed, and the unnamed at the end dropped.</summary>
    public static CourtNames Of(IEnumerable<string?>? names)
    {
        var trimmed = (names ?? []).Select(name => name?.Trim() ?? "").ToList();
        while (trimmed.Count > 0 && trimmed[^1].Length == 0)
        {
            trimmed.RemoveAt(trimmed.Count - 1);
        }

        return trimmed.Count == 0 ? None : new CourtNames(trimmed);
    }

    /// <summary>A court's name, by its number from 1; none if it has none.</summary>
    public string? Of(int court) => court >= 1 && court <= Names.Count && Names[court - 1].Length > 0 ? Names[court - 1] : null;

    /// <summary>Whether the first <paramref name="courts"/> courts have the same names in both: all a week of so many shows.</summary>
    public bool SameFor(CourtNames other, int courts) =>
        Enumerable.Range(1, courts).All(court => Of(court) == other.Of(court));

    public bool Equals(CourtNames? other) => other is not null && Names.SequenceEqual(other.Names);

    public override int GetHashCode()
    {
        var hash = default(HashCode);
        foreach (var name in Names)
        {
            hash.Add(name);
        }

        return hash.ToHashCode();
    }
}
