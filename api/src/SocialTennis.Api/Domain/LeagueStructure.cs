using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<LeagueStructure>))]
public enum LeagueStructure
{
    Divisional = 1,

    Knockout = 2,
}
