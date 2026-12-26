using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// StandingIn is of any League of a Club they're a member of, whether or not they're in it. Page counts Leagues.
/// </summary>
public record GetPlayerGamesResponse(IReadOnlyList<PlayerGamesLeague> Leagues, IReadOnlyList<StandingInGame> StandingIn, PageInfo Page);
