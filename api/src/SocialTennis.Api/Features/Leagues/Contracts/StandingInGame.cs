using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// The one Game they see of a League they aren't in. Opponents has Substitutes. Withdrawn: someone it needs has left
/// the League, though a Score from before still goes in.
/// </summary>
public record StandingInGame(
    Guid GameId,
    Guid LeagueId,
    string LeagueName,
    string ClubName,
    LeagueStageSummary Stage,
    int YourSide,
    Guid SubForPlayerId,
    string SubFor,
    IReadOnlyList<string> Partners,
    IReadOnlyList<string> Opponents,
    LadderGameScore? Score,
    bool NotPlayed,
    DateOnly? Date,
    TimeOnly? StartTime,
    string? Court,
    bool Withdrawn = false,
    ScoreTurn? Turn = null);
