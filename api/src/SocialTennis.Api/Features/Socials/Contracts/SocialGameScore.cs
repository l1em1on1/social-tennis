namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>Version goes back with a correction: one made from an older score is refused (ADR-0018).</summary>
public record SocialGameScore(int Side1, int Side2, uint Version);
