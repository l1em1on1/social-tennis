namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>Email is null for an unclaimed Player.</summary>
public record PastResultNamePlayer(Guid PlayerId, string Name, string? Email, int? Level);
