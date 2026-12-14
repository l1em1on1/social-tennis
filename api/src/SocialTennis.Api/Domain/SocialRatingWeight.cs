using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>How much a Social's games count toward Rating (ADR-0044): its managers say, while it keeps scores.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<SocialRatingWeight>))]
public enum SocialRatingWeight
{
    /// <summary>As much as a League Game.</summary>
    Full = 1,

    /// <summary>Half as much: a new Social's, since its games are shorter.</summary>
    Half = 2,

    /// <summary>Not at all: its scores move no Rating.</summary>
    None = 3,
}
