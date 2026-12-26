using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// TimeZone is the Club's (ADR-0016). DivisionSize and StandingsMode are null but for a Divisional League of Teams.
/// PartnerRequest is another Player's, naming this one. PartnerCandidates is null but for a doubles League they could
/// ask to join.
/// </summary>
public record PlayerLeague(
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
    bool ConfirmScores,
    int ParticipantCount,
    bool Joined,
    PlayerLeagueJoinRequest? JoinRequest,
    string? PartnerName,
    PlayerLeaguePartnerRequest? PartnerRequest,
    LeagueStageSummary? Stage,
    PlayerLeaguePlace? Place,
    PlayerLeagueWithdrawal? Withdrawal = null,
    bool Ended = false,
    IReadOnlyList<LeaguePartner>? PartnerCandidates = null);
