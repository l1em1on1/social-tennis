namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One round of a week's draw for one of the caller's Players (#16): where, when, and with and against whom.</summary>
/// <param name="StartTime">When the round starts, where the Club is.</param>
/// <param name="Partner">Their partner; null in singles.</param>
/// <param name="Opponents">The other side: two, or one in singles.</param>
public record SocialPlayerRound(
    int Round,
    TimeOnly StartTime,
    int Court,
    bool Singles,
    SocialGamePlace? Partner,
    IReadOnlyList<SocialGamePlace> Opponents);
