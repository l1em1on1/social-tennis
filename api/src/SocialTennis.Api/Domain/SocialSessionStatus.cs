using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>Where one week of a Social is (#15, ADR-0038), by the clock and the Club's time zone (ADR-0016).</summary>
[JsonConverter(typeof(JsonStringEnumConverter<SocialSessionStatus>))]
public enum SocialSessionStatus
{
    /// <summary>Not open for replies yet: it opens when the week before ends, or when a manager opens it early.</summary>
    Upcoming = 1,

    /// <summary>Open for replies, until it starts.</summary>
    Open = 2,

    /// <summary>Being played: replies are closed, and the week after opens when it ends.</summary>
    Started = 3,

    Ended = 4,

    /// <summary>Not played. It counts as ended, so the week after it opens as it would after one played.</summary>
    Cancelled = 5,
}
