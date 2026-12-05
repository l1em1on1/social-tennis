namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One round of a week's draw for one of the caller's Players (#16): where, when, and with and against whom.</summary>
/// <param name="GameId">The game they play in it: what its score is entered against (PR 7).</param>
/// <param name="StartTime">When the round starts, where the Club is.</param>
/// <param name="CourtNumber">The Club's number for the court (#352), as the game's; null when the week has no court there now.</param>
/// <param name="Side">Their side of the game, 1 or 2: the score's own order.</param>
/// <param name="Partner">Their partner; null in singles.</param>
/// <param name="Opponents">The other side: two, or one in singles.</param>
/// <param name="Score">The game's score, side 1's games first; null until one is entered.</param>
/// <param name="CanScore">They may enter its score, or correct it, now: as the game's own.</param>
public record SocialPlayerRound(
    int Round,
    Guid GameId,
    TimeOnly StartTime,
    int Court,
    int? CourtNumber,
    bool Singles,
    int Side,
    SocialGamePlace? Partner,
    IReadOnlyList<SocialGamePlace> Opponents,
    SocialGameScore? Score,
    bool CanScore);
