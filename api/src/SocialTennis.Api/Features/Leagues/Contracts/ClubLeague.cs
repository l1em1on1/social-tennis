using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>One of a Club's Leagues, as a Manager sees it in a list.</summary>
/// <param name="DivisionSize">Teams per Division, for a Divisional League of Teams (ADR-0031); null otherwise.</param>
/// <param name="StandingsMode">How its Standings rank, for a Divisional League of Teams; null otherwise.</param>
/// <param name="PendingRequestCount">Join Requests waiting for a Manager's decision.</param>
/// <param name="Stage">The current Stage; null until the League starts.</param>
/// <param name="Ended">Its last Stage has closed (<see cref="GetClubLeagues"/>).</param>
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
