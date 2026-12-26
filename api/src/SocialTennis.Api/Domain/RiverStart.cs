using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>The only round of the river that's drawn.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<RiverStart>))]
public enum RiverStart
{
    ByLevel = 1,
    AtRandom = 2,
}
