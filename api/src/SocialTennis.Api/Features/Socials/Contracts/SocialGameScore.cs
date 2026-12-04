namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A game's score (#16, PR 7): the games each side won, "6–4", and the version a correction sends back.</summary>
/// <param name="Side1">The games side 1 won.</param>
/// <param name="Side2">The games side 2 won: the same as side 1's for a level score, which the river doesn't take.</param>
/// <param name="Version">The game's version when read (ADR-0018): a correction made from an older one is refused.</param>
public record SocialGameScore(int Side1, int Side2, uint Version);
