using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<ChallengeScoreStatus>))]
public enum ChallengeScoreStatus
{
    /// <summary>For the other side to confirm, or for the days it has to run out.</summary>
    Waiting,

    /// <summary>The sides disagree: what's entered is the latest either said, for the other to confirm.</summary>
    Queried,

    /// <summary>Final, and the only one that counts.</summary>
    Approved,
}
