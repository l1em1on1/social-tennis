using System.Text.Json.Serialization;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// What <see cref="GameRules"/> says to one operation on a Game, as its Match read carries it (#289): permitted, already
/// so, or the refusal. A refusal's wire name is the <c>type</c> of the 409 the write would give (ADR-0017), so the web
/// has one set of words for both.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<GameOperationAnswer>))]
public enum GameOperationAnswer
{
    /// <summary>The write would go ahead.</summary>
    [JsonStringEnumMemberName("permitted")]
    Permitted,

    /// <summary>It's so already: the write would change nothing, and answer as if it had.</summary>
    [JsonStringEnumMemberName("already-so")]
    AlreadySo,

    [JsonStringEnumMemberName(GameRefusal.NotPlayed)]
    NotPlayed,

    [JsonStringEnumMemberName(GameRefusal.AlreadyScored)]
    AlreadyScored,

    [JsonStringEnumMemberName(GameRefusal.NotScored)]
    NotScored,

    [JsonStringEnumMemberName(GameRefusal.SideWithdrawn)]
    SideWithdrawn,

    [JsonStringEnumMemberName(GameRefusal.StageClosed)]
    StageClosed,
}
