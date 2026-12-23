namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>One of a Player's Games this Stage.</summary>
/// <param name="YourSide">The Player's Side, 1 or 2, to read the Score and its winner by.</param>
/// <param name="Partners">The Player's partner in doubles; none in singles. The Team's regulars, as on the ladder.</param>
/// <param name="Opponents">The other Side's Players: its regulars, as on the ladder.</param>
/// <param name="Score">None until it's entered.</param>
/// <param name="NotPlayed">A Manager marked it not played: it counts for nothing.</param>
/// <param name="Date">The Date its Players agreed; none until one of them sets it.</param>
/// <param name="StartTime">When it starts on its Date, in the Club's time zone; none until agreed, or for a Game arranged before start times came in.</param>
/// <param name="Court">Where, as its Players noted it; none if they didn't.</param>
/// <param name="Substitutes">Who stands in for whom in it, on either Side, the Player included; none if nobody does.</param>
/// <param name="Withdrawn">Someone it needs has left the League: it isn't arranged any more, though a Score from before still goes in.</param>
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
    bool Withdrawn = false);
