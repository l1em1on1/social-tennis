using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>How round 1 of up and down the river is drawn (#16): the only round it draws.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<RiverStart>))]
public enum RiverStart
{
    ByLevel = 1,
    AtRandom = 2,
}
