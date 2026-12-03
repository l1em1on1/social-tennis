namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A member of the Social's Club who isn't In that week, for its manager to add (#15).</summary>
/// <param name="Email">Only for a manager of the Club, since two members can share a name; null for a Social manager (ADR-0024).</param>
public record SocialAddablePlayer(Guid PlayerId, string Name, string? Email);
