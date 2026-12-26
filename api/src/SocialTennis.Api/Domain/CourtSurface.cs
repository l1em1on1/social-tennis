using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>Starts with the two the first Club has. Others are added when a Club asks.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<CourtSurface>))]
public enum CourtSurface
{
    Astro = 1,

    Acrylic = 2,
}
