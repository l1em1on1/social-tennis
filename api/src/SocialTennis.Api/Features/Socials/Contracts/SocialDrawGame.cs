namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One game of a round (#16): its court and its two sides, of two each, or one each in singles.</summary>
public record SocialDrawGame(int Court, bool Singles, IReadOnlyList<SocialGamePlace> Side1, IReadOnlyList<SocialGamePlace> Side2);
