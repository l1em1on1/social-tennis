namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// Name is null for someone with no Player in the Club. Email only for a manager of the Club (ADR-0024).
/// </summary>
public record LeagueManagerSummary(Guid UserId, string? Name, string? Email);
