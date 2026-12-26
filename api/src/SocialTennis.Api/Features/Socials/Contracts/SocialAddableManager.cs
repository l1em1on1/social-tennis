namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// One login, which may hold several Players. Email only for a manager of the Club, since two members can share a name
/// (ADR-0024).
/// </summary>
public record SocialAddableManager(Guid UserId, IReadOnlyList<string> Names, string? Email);
