using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<PlayerGender>))]
public enum PlayerGender
{
    Male = 1,
    Female = 2,
}
