using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>A League Game, for its Match screen.</summary>
/// <param name="ScoreFormat">What its Score is checked against.</param>
/// <param name="Division">The Division it is played in, 1 at the top.</param>
/// <param name="Sides">Side 1, then Side 2, each with who plays it: a Substitute in the place of the regular they stand in for.</param>
/// <param name="Substitutes">Who stands in for whom, Side 1 first; none if nobody does.</param>
/// <param name="Score">None until it's entered.</param>
/// <param name="NotPlayed">A Manager marked it not played: it counts for nothing, and takes no Score.</param>
/// <param name="YourPlayerIds">
/// The signed-in User's Players who play in it, any of whom can enter its
/// Score. The Acting Player may be another of them, or none.
/// </param>
/// <param name="YourRegularPlayerIds">
/// The signed-in User's Players on its Teams, whether they play it or not: one of them, or a Manager, names
/// its Substitutes. A regular who is replaced is here and not in <paramref name="YourPlayerIds"/>; a Substitute is
/// the other way round.
/// </param>
/// <param name="CanManage">The signed-in User runs its League, so may record, override or set aside its Score.</param>
/// <param name="Operations">
/// What the signed-in User may do with it now, operation by operation, as each write would answer: a Player's
/// operations if <paramref name="YourPlayerIds"/> has any (about the User, not the Acting Player, who may be none of
/// them), a Manager's if <paramref name="CanManage"/>, and none of either otherwise.
/// </param>
/// <param name="SubstitutesAllowed">Its League allows Substitutes.</param>
/// <param name="CanNameSubstitutes">
/// The signed-in User may name, change or remove its Substitutes now: they hold one of its regulars and someone on
/// that Side hasn't withdrawn, or they run its League and some regular in it hasn't; its League allows them; and it
/// has no Score, isn't marked not played and its Stage is open. Removing one is allowed with the League's setting off
/// too.
/// </param>
/// <param name="Managers">Who runs its League, by name; none if its Club's managers do.</param>
/// <param name="History">Every change to its Score, the latest first; none before it's entered.</param>
/// <param name="TimeZone">The Club's IANA time zone, which the history's times are shown in (ADR-0016).</param>
/// <param name="Today">Today in the Club's time zone: a Game can't have been played after it.</param>
/// <param name="Date">The Date its Players agreed; none until one of them sets it.</param>
/// <param name="StartTime">When it starts on its Date, in the Club's time zone; none until agreed, or for a Game arranged before start times came in.</param>
/// <param name="Court">Where, as its Players noted it; free text, none if they didn't.</param>
/// <param name="DateSetBy">The Player who set the Date last ("Former player" once their account is deleted); none if nobody has.</param>
/// <param name="Availability">The days and times that suit everyone in it: only for its own Players, while its Stage is open.</param>
public record GetGameResponse(
    Guid Id,
    Guid LeagueId,
    string LeagueName,
    string ClubName,
    LeagueType Type,
    ScoreFormat ScoreFormat,
    GameStage Stage,
    int Division,
    IReadOnlyList<GameSideSummary> Sides,
    IReadOnlyList<GameSubstituteSummary> Substitutes,
    GameScore? Score,
    bool NotPlayed,
    IReadOnlyList<ScoreHistoryEntry> History,
    IReadOnlyList<Guid> YourPlayerIds,
    IReadOnlyList<Guid> YourRegularPlayerIds,
    bool CanManage,
    GameOperations Operations,
    bool SubstitutesAllowed,
    bool CanNameSubstitutes,
    IReadOnlyList<LeagueManagerName> Managers,
    string TimeZone,
    DateOnly Today,
    DateOnly? Date,
    TimeOnly? StartTime,
    string? Court,
    string? DateSetBy,
    GameAvailability? Availability);
