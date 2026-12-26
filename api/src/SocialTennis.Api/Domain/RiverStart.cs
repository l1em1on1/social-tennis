using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>For round 1, the only round of the river that's drawn: later ones come from scores.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<RiverStart>))]
public enum RiverStart
{
    ByLevel = 1,
    AtRandom = 2,
}
