using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Players.Contracts;

public record GetPlayersResponse(IReadOnlyList<PlayerSummary> Players, PageInfo Page);
