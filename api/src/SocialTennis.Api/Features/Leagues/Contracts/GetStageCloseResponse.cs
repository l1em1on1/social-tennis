namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// NextStage is null when this Stage is the League's last. Waiting can join at the bottom; Replaceable can take a
/// withdrawn Team's place, in Foursomes too.
/// </summary>
public record GetStageCloseResponse(
    LeagueStageSummary Stage,
    DateOnly LeagueEndDate,
    bool HeldUp,
    IReadOnlyList<LadderDivision> Divisions,
    LadderAwaiting Awaiting,
    IReadOnlyList<CloseWaitingTeam> Waiting,
    CloseNextStage? NextStage,
    IReadOnlyList<CloseWaitingTeam> Replaceable);
