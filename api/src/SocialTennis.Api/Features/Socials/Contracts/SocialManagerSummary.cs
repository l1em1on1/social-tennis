namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Name is null for someone with no Player in the Club. Email only for a manager of the Club: members see names, never
/// emails (ADR-0024).
/// </summary>
public record SocialManagerSummary(Guid UserId, string? Name, string? Email);
