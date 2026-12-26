namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Court is the draw's number, from 1. CourtNumber is the Club's: null when the week has fewer courts than when the
/// draw was made.
/// </summary>
public record SocialDrawGame(
    Guid Id,
    int Court,
    int? CourtNumber,
    bool Singles,
    IReadOnlyList<SocialGamePlace> Side1,
    IReadOnlyList<SocialGamePlace> Side2,
    SocialGameScore? Score,
    bool CanScore);
