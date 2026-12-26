using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// Partners and Opponents are the regulars, as on the ladder. StartTime is in the Club's time zone. Withdrawn: someone
/// it needs has left the League, so it isn't arranged any more, though a Score from before still goes in. Turn
/// is this Player's, so null when a Substitute played for them.
/// </summary>
public record PlayerGame(
    Guid GameId,
    int YourSide,
    IReadOnlyList<string> Partners,
    IReadOnlyList<string> Opponents,
    LadderGameScore? Score,
    bool NotPlayed,
    DateOnly? Date,
    TimeOnly? StartTime,
    string? Court,
    IReadOnlyList<PlayerGameSubstitute> Substitutes,
    bool Withdrawn = false,
    ScoreTurn? Turn = null);
