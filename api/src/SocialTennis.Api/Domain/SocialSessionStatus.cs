using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<SocialSessionStatus>))]
public enum SocialSessionStatus
{
    /// <summary>It opens when the week before ends, or when a manager opens it early.</summary>
    Upcoming = 1,

    Open = 2,

    /// <summary>Replies are closed, and the week after opens when it ends.</summary>
    Started = 3,

    Ended = 4,

    /// <summary>It counts as ended, so the week after it opens as it would after one played.</summary>
    Cancelled = 5,
}
