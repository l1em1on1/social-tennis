using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<ChallengeState>))]
public enum ChallengeState
{
    /// <summary>Someone named in it hasn't answered.</summary>
    Waiting,
    On,
    Declined,
    Cancelled,

    /// <summary>Its date passed with an answer missing.</summary>
    Expired,
}
