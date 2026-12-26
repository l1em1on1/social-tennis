using System.Text.Json.Serialization;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Json;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// A refusal's wire name is the type of the 409 the write would give (ADR-0017), so the web has one set of words for
/// both.
/// </summary>
[JsonConverter(typeof(KebabCaseEnumConverter<GameOperationAnswer>))]
public enum GameOperationAnswer
{
    Permitted,

    /// <summary>The write would change nothing, and answer as if it had.</summary>
    AlreadySo,

    NotPlayed,

    AlreadyScored,

    NotScored,

    SideWithdrawn,

    StageClosed,
}
