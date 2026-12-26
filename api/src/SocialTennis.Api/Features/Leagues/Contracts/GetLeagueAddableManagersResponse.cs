using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record GetLeagueAddableManagersResponse(IReadOnlyList<LeagueAddableManager> Managers, PageInfo Page);
