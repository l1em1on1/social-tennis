namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// A Game a Player plays as a Substitute, in a League whose Stage is open: what Home shows under "Standing in",
/// whether or not they are in that League. It is the one Game of it they see.
/// </summary>
/// <param name="Stage">The Game's Stage: it is due by the end of its EndDate (ADR-0016).</param>
/// <param name="YourSide">The Side they play on, 1 or 2, to read the Score and its winner by.</param>
/// <param name="SubForPlayerId">The regular Player they stand in for.</param>
/// <param name="SubFor">That Player's name.</param>
/// <param name="Partners">Who plays on their Side with them; none in singles.</param>
/// <param name="Opponents">Who plays on the other Side, Substitutes included.</param>
/// <param name="Score">None until it's entered; once it is, the Game stays here until its Stage closes.</param>
/// <param name="NotPlayed">A Manager marked it not played.</param>
/// <param name="Date">The Date its Players agreed; none until one of them sets it.</param>
/// <param name="StartTime">When it starts on its Date, in the Club's time zone.</param>
/// <param name="Court">Where, as its Players noted it.</param>
/// <param name="Withdrawn">Someone it needs has left the League: it isn't arranged any more, though a Score from before still goes in.</param>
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
    bool Withdrawn = false);
