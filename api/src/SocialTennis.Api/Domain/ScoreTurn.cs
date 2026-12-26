using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>What a side may do about a Score that isn't settled.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<ScoreTurn>))]
public enum ScoreTurn
{
    /// <summary>Asked: confirm or query it.</summary>
    Answer,

    /// <summary>It queried the Score, and may still confirm it or change what it said. Nobody waits for it.</summary>
    Reconsider,

    /// <summary>Its Score was queried: accept the other, or change its own.</summary>
    Decide,
}
