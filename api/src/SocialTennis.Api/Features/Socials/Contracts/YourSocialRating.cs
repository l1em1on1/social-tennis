namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>From the latest ratings calculation.</summary>
public record YourSocialRating(Guid PlayerId, string Name, int Rating, int Games);
