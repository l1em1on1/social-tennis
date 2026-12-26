namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>From the last nightly run.</summary>
public record YourSocialRating(Guid PlayerId, string Name, int Rating, int Games);
