using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// YourPlayerIds are the signed-in User's own who play in it, and the Acting Player may be none of them.
/// YourRegularPlayerIds are those on its Teams: a regular who is replaced is only there, and a Substitute only in the
/// first. DateSetBy is "Former player" once their account is deleted. Availability is only for its own Players, while
/// its Stage is open. StartTime is in the Club's time zone, and TimeZone is what the history's instants
/// are shown in (ADR-0016).
/// </summary>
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
