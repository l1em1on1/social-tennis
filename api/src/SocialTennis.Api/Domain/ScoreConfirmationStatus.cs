using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<ScoreConfirmationStatus>))]
public enum ScoreConfirmationStatus
{
    Waiting,
    Confirmed,

    /// <summary>The Score entered goes on counting until this is settled.</summary>
    Queried,
}
