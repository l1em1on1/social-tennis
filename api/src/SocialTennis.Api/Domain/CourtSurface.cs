using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>
/// What a <see cref="Court"/> is laid with (#352): a fixed list (the owner, 2026-12-04), starting with the two the first
/// Club has. Others (grass, clay, artificial clay, macadam) are added when a Club asks.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<CourtSurface>))]
public enum CourtSurface
{
    /// <summary>Artificial grass.</summary>
    Astro = 1,

    /// <summary>A hard court, acrylic-coated.</summary>
    Acrylic = 2,
}
