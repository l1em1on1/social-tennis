using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record GetAddablePlayersResponse(IReadOnlyList<AddablePlayer> Players, PageInfo Page);
