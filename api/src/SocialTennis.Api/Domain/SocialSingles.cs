using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<SocialSingles>))]
public enum SocialSingles
{
    None = 1,

    /// <summary>Doubles, and two left over can take a singles court.</summary>
    Allowed = 2,

    Only = 3,
}
