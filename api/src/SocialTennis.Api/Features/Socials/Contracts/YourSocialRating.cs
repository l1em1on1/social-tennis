namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One of the caller's Players' rating in a Social, from its own scored games, as the last nightly run worked it out.</summary>
/// <param name="Games">How many games it's from: at least one.</param>
public record YourSocialRating(Guid PlayerId, string Name, int Rating, int Games);
