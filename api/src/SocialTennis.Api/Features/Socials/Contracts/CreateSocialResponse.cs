namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>The Social just created, and its first week, which is open for replies already.</summary>
public record CreateSocialResponse(Guid Id, string Name, DateOnly FirstDate);
