using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<SocialRatingWeight>))]
public enum SocialRatingWeight
{
    Full = 1,

    /// <summary>A new Social's, since its games are shorter.</summary>
    Half = 2,

    None = 3,
}
