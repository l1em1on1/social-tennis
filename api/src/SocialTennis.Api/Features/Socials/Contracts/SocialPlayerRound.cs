namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Side is 1 or 2, the score's own order. CourtNumber is the Club's: null when the week has no court there now.
/// </summary>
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
