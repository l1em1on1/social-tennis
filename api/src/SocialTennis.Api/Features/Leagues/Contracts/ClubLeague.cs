using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// DivisionSize and StandingsMode are null but for a Divisional League of Teams. Stage is null until it starts.
/// </summary>
public record ClubLeague(
    Guid Id,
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
    int ParticipantCount,
    int PendingRequestCount,
    LeagueStageSummary? Stage,
    bool Ended);
