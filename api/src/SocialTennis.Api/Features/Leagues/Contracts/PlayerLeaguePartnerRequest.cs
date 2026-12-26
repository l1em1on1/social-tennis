namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>The partner can take it back. PlayerId is who asked, which addresses the request.</summary>
public record PlayerLeaguePartnerRequest(Guid PlayerId, string Name, DateTimeOffset RequestedAt);
