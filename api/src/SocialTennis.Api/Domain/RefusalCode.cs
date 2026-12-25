using System.Text.Json;
using System.Text.Json.Serialization;
using SocialTennis.Api.Json;

namespace SocialTennis.Api.Domain;

/// <summary>
/// Why a rule refuses a request: the <c>type</c> of its ProblemDetails (ADR-0017), which the web finds its words by.
/// On the wire it's kebab-case: <c>stage-closed</c>.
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
