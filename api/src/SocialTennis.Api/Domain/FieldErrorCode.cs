using System.Text.Json.Serialization;
using SocialTennis.Api.Json;

namespace SocialTennis.Api.Domain;

/// <summary>
/// What's wrong with a field, which the web finds its words by. Kebab-case on the wire: set-too-long. Limit, where a
/// comment gives one, is the <see cref="FieldProblem"/>'s.
/// </summary>
[JsonConverter(typeof(KebabCaseEnumConverter<FieldErrorCode>))]
public enum FieldErrorCode
{
    /// <summary>Nothing the web's forms send, so no more is said.</summary>
    Invalid,

    NoSets,

    /// <summary>Limit: how many the League plays, 1 or 3.</summary>
    TooManySets,
    GameAlreadyWon,
    GameUnfinished,
    NotARetirement,

    /// <summary>Limit: the most games or points a Set takes.</summary>
    GamesOutOfRange,

    // The rest of a Set's. Limit, if any: the games that win it.
    SetTooLong,
    SetUnfinished,
    SetWonByBoth,
    TiebreakToPlay,
    TiebreakMissing,
    TiebreakHalfMissing,
    TiebreakLost,
    TiebreakFinished,
    TiebreakNotPlayed,

    // A tiebreak's points. Limit, if any: those that win it.
    TiebreakTooShort,
    TiebreakTooClose,
    TiebreakTooLong,
    MatchTiebreakTooShort,
    MatchTiebreakTooClose,
    MatchTiebreakTooLong,
    MatchTiebreakHasPoints,

    /// <summary>With the Stage's number and first day.</summary>
    PlayedBeforeStage,
    PlayedInFuture,
    SameScore,

    /// <summary>Limit: its most characters.</summary>
    NoteTooLong,
}
