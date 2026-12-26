namespace SocialTennis.Api.Domain;

/// <summary>
/// The top court first: the draw's court 1. A value: two are equal when they pick the same courts in the same order.
/// </summary>
public sealed record CourtPicks
{
    public static readonly CourtPicks None = new([]);

    private CourtPicks(IReadOnlyList<Guid> ids) => Ids = ids;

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
