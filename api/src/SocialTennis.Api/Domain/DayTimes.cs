using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<DayTimes>))]
public enum DayTimes
{
    Default,

    AnyTime,

    Window,
}
