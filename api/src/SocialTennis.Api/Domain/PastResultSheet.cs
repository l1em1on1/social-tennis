using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<PastResultSheet>))]
public enum PastResultSheet
{
    Doubles = 1,

    Singles = 2,
}
