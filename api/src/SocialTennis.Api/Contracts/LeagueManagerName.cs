namespace SocialTennis.Api.Contracts;

/// <summary>Never an email (ADR-0024). Name is null for someone with no Player in the League's Club.</summary>
public record LeagueManagerName(string? Name);
