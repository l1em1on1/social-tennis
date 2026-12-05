using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>The envelope for <see cref="GetLeagueAddableManagers"/> (ADR-0012).</summary>
public record GetLeagueAddableManagersResponse(IReadOnlyList<LeagueAddableManager> Managers, PageInfo Page);
