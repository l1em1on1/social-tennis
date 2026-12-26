using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<ScoreChangeKind>))]
public enum ScoreChangeKind
{
    Entered = 1,

    /// <summary>While the Stage was open.</summary>
    Corrected = 2,

    /// <summary>After the Stage closes too.</summary>
    Overridden = 3,

    /// <summary>For a Game nobody had scored.</summary>
    Recorded = 4,

    /// <summary>By the side that entered it, to what the other side said.</summary>
    Accepted = 5,
}
