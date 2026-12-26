using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>One list, split by <see cref="PlayerLeague.Joined"/>.</summary>
public record GetPlayerLeaguesResponse(IReadOnlyList<PlayerLeague> Leagues, PageInfo Page);
