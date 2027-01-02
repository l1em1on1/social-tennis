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

    // Text. Limit, if any: its most characters.
    NameMissing,
    NameTooLong,
    TextTooLong,
    OddCharacters,

    // A range of Levels. An end's own runs from Min to Limit.
    LevelRangeHalfGiven,
    LevelOutOfRange,
    LevelRangeUpsideDown,

    // Setting up a League. A number's range runs from Min to Limit.
    LeagueEndsTooSoon,
    StageLengthOutOfRange,
    DivisionSizeOutOfRange,

    // A Social's settings, or one week's. A round's length runs from Min to Limit, in minutes.
    SocialEndsTooSoon,
    NoCourts,

    /// <summary>Limit: the most a Social takes.</summary>
    TooManyCourts,
    CourtNotTheClubs,
    RoundLengthOutOfRange,
    RoundLongerThanSocial,

    /// <summary>With the Date of a week whose own times don't last a round.</summary>
    WeekShorterThanRound,

    /// <summary>The same, for a week that can't be changed until ChangesFrom.</summary>
    LaterWeekShorterThanRound,
    StartTimeGone,

    /// <summary>Min: a round's minutes.</summary>
    ShorterThanRound,

    // A Challenge's date.
    DateGone,

    /// <summary>Limit: the most days ahead.</summary>
    DateTooFarAhead,

    // Closing a Stage: the next one's dates.
    LastStage,
    NextStageUndated,
    NextStageHalfDated,
    NextStageEndsTooSoon,

    /// <summary>Date: the first it can start on.</summary>
    NextStageTooSoon,

    /// <summary>Date: the League's last day.</summary>
    NextStageEndsAfterLeague,

    // Closing a Stage: who replaces the Teams that have withdrawn.
    ReplacementsDontFit,
    FoursomesReplacementMissing,

    /// <summary>With the Division's number.</summary>
    DivisionLeftEmpty,
    DivisionLeftWithOne,
}
