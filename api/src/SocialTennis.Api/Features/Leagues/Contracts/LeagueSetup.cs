using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>DivisionSize and StandingsMode are null but for a Divisional League of Teams.</summary>
public record LeagueSetup(
    LeagueStructure Structure,
    DateOnly StartDate,
    DateOnly EndDate,
    StageLength StageLength,
    StageRoll? StageRoll,
    ScoreFormat ScoreFormat,
    int? DivisionSize,
    StandingsMode? StandingsMode,
    bool ConfirmScores = false);
