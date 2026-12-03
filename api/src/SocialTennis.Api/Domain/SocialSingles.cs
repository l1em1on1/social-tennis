using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>Whether a Social plays singles (#15, ADR-0038).</summary>
[JsonConverter(typeof(JsonStringEnumConverter<SocialSingles>))]
public enum SocialSingles
{
    /// <summary>Doubles only: four places a court.</summary>
    None = 1,

    /// <summary>Doubles, and two left over can take a singles court.</summary>
    Allowed = 2,

    /// <summary>Singles only: two places a court.</summary>
    Only = 3,
}
