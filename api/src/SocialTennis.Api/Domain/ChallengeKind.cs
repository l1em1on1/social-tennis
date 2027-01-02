using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>See CONTEXT.md, Challenge.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<ChallengeKind>))]
public enum ChallengeKind
{
    Friendly,
    Private,

    /// <summary>Toward its Players' Ratings too. Made only while the Club lets challenges count.</summary>
    Counts,
}
