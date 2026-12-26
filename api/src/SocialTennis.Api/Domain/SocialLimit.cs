using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<SocialLimit>))]
public enum SocialLimit
{
    Levels = 1,

    /// <summary>A Club manager gives it.</summary>
    NoLevel = 2,

    /// <summary>A Player whose gender isn't set may still reply.</summary>
    Gender = 3,

    NotInvited = 4,
}
