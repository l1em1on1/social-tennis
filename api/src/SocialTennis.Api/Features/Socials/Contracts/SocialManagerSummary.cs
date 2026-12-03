namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>Someone a Social was given to, or who created it (#15).</summary>
/// <param name="Name">Their Player in the Social's Club; null if they have none there.</param>
/// <param name="Email">Only for a manager of the Club, who gives and takes Socials: members see names, never emails.</param>
public record SocialManagerSummary(Guid UserId, string? Name, string? Email);
