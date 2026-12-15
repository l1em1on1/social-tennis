using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>What keeps a Player from replying In or Maybe themselves: one of a Social's limits, or its invitations.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<SocialLimit>))]
public enum SocialLimit
{
    /// <summary>The Social has a Level range, and the Player's Level is outside it.</summary>
    Levels = 1,

    /// <summary>The Social has a Level range, and the Player has no Level yet: a Club manager gives it.</summary>
    NoLevel = 2,

    /// <summary>The Social is for one gender, and the Player is the other. A Player whose gender isn't set may reply.</summary>
    Gender = 3,

    /// <summary>The Social is invitation only, and the Player isn't invited.</summary>
    NotInvited = 4,
}
