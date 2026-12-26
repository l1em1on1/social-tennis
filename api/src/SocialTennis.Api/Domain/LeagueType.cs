using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary><see cref="Foursomes"/> is <see cref="LeagueStructure.Divisional"/> only.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<LeagueType>))]
public enum LeagueType
{
    SinglesMen = 1,
    SinglesWomen = 2,
    SinglesMixed = 3,
    DoublesMen = 4,
    DoublesWomen = 5,
    DoublesMix = 6,
    Foursomes = 7,
}
