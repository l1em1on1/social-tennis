using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>How a League is played, as its Manager set it up.</summary>
/// <param name="DivisionSize">Teams per Division, for a Divisional League of Teams; null otherwise.</param>
/// <param name="StandingsMode">How its Standings rank, for a Divisional League of Teams; null otherwise.</param>
public record LeagueSetup(
    LeagueStructure Structure,
    DateOnly StartDate,
    DateOnly EndDate,
    StageLength StageLength,
    StageRoll? StageRoll,
    ScoreFormat ScoreFormat,
    int? DivisionSize,
    StandingsMode? StandingsMode);
