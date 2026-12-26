namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>SocialName is "another social" for an invitation-only one the caller isn't shown.</summary>
public record SocialCourtClash(Guid CourtId, string SocialName);
