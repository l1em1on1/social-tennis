namespace SocialTennis.Api.Domain;

/// <summary>
/// The courts a Social picks as its usual ones, or a week for itself (#352), in order: the first is the draw's court 1,
/// the top court, and the next court 2. They start in number order, and its managers move them up or down.
/// </summary>
/// <remarks>A value: two are equal when they pick the same courts in the same order, so a week's settings compare by them.</remarks>
public sealed record CourtPicks
{
    public static readonly CourtPicks None = new([]);

    private CourtPicks(IReadOnlyList<Guid> ids) => Ids = ids;

    /// <summary>Each court's id, the top court first.</summary>
    public IReadOnlyList<Guid> Ids { get; }

    public static CourtPicks Of(IEnumerable<Guid>? ids) => ids is null ? None : new CourtPicks([.. ids]);

    public bool Equals(CourtPicks? other) => other is not null && Ids.SequenceEqual(other.Ids);

    public override int GetHashCode()
    {
        var hash = default(HashCode);
        foreach (var id in Ids)
        {
            hash.Add(id);
        }

        return hash.ToHashCode();
    }
}
