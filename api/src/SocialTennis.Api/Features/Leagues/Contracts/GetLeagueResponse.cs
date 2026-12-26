using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// TimeZone is the Club's (ADR-0016). DivisionSize and StandingsMode are null but for a Divisional League of Teams.
/// Managers is empty when only its Club's managers run it.
/// </summary>
public record GetLeagueResponse(
    Guid Id,
    Guid ClubId,
    string ClubName,
    string TimeZone,
    string Name,
    LeagueType Type,
    LeagueStructure Structure,
    DateOnly StartDate,
    DateOnly EndDate,
    StageLength StageLength,
    StageRoll? StageRoll,
    ScoreFormat ScoreFormat,
    int? DivisionSize,
    StandingsMode? StandingsMode,
    bool SubstitutesAllowed,
    bool ConfirmScores,
    IReadOnlyList<LeagueParticipantSummary> Participants,
    IReadOnlyList<LeagueJoinRequestSummary> JoinRequests,
    IReadOnlyList<LeagueTeamSummary> Teams,
    LeagueStageSummary? Stage,
    IReadOnlyList<LeagueManagerSummary> Managers,
    bool RunsClub,
    IReadOnlyList<LeagueWithdrawalSummary> WithdrawalRequests);
