using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<ClubRoleKind>))]
public enum ClubRoleKind
{
    Manager = 1,

    LeagueManager = 2,

    SocialManager = 3,

    CoachingManager = 4,
}
