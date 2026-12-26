using System.Text.Json;
using System.Text.Json.Serialization;
using SocialTennis.Api.Json;

namespace SocialTennis.Api.Domain;

/// <summary>
/// The type of the refusal's ProblemDetails (ADR-0017), which the web finds its words by. Kebab-case on the wire:
/// stage-closed.
/// </summary>
[JsonConverter(typeof(KebabCaseEnumConverter<RefusalCode>))]
public enum RefusalCode
{
    AdminBySetting,
    AlreadyAsked,
    AlreadyDecided,
    AlreadyInATeam,
    AlreadyInGame,
    AlreadyInLeague,
    AlreadyLeaving,
    AlreadyScored,
    AlreadyStarted,
    AlreadyWithdrawn,
    CalledLately,
    CoachingPlayersIn,
    CourtNumberTaken,
    DivisionTooSmall,
    DrawChanged,
    FoursomesFixed,
    GameScored,
    InARequest,
    InATeam,
    JoinRequestDecided,
    KnockoutNotYet,
    LastAdmin,
    LastStage,
    LeagueChanged,
    LeagueEnded,
    ListChanged,
    NameAlreadyHeld,
    NamedAsPartner,
    NoDraw,
    NoLevel,
    NoPlayerInClub,
    NoScores,
    NoTieToMark,
    NotAClubMember,
    NotADoublesLeague,
    NotALeagueManager,
    NotASocialManager,
    NotDoubles,
    NotInDivision,
    NotInGame,
    NotInTheDraw,
    NotInvited,
    NotOnSide,
    NotOnTheLadder,
    NotPlayed,
    NotScored,
    NotTheAsker,
    NotTheRiver,
    NotUnpaired,
    NotWaiting,
    NothingToAnswer,
    OnTheLadder,
    OtherGender,
    OutsideLevels,
    OwnAccount,
    PartnerInARequest,
    PartnerInATeam,
    PartnerLeaving,
    PartnerNotAClubMember,
    PlayerLimit,
    ScoreChanged,
    ScoreToAnswer,
    SelfRemoval,
    SessionCancelled,
    SessionEnded,
    SessionNotOpen,
    SessionNotStarted,
    SessionOff,
    SessionStarted,
    SharedNameNotPicked,
    SideWithdrawn,
    SocialEnded,
    StageClosed,
    StageQueueNotEmpty,
    StandingsChanged,
    SubstitutesOff,
    TeamHasResults,
    TeamWithdrawn,
    TooFewToDraw,
    WeekFull,
}

public static class RefusalCodeExtensions
{
    public static string OnTheWire(this RefusalCode code) => JsonNamingPolicy.KebabCaseLower.ConvertName(code.ToString());
}
