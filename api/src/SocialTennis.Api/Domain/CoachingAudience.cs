using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<CoachingAudience>))]
public enum CoachingAudience
{
    Adults = 1,

    Juniors = 2,
}
