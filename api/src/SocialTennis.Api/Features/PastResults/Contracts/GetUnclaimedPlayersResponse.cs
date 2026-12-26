using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.PastResults.Contracts;

public record GetUnclaimedPlayersResponse(IReadOnlyList<UnclaimedPlayer> Players, PageInfo Page);
