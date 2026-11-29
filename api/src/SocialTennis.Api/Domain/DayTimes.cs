using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>When a Player is free on a day they picked (#276): their default time for its weekday, any time, or a window of its own.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<DayTimes>))]
public enum DayTimes
{
    /// <summary>The Player's default time for its weekday (<see cref="DefaultTime"/>): any time if they have none.</summary>
    Default,

    /// <summary>Any time, whatever the default says.</summary>
    AnyTime,

    /// <summary>From one time to another, the day's own.</summary>
    Window,
}
