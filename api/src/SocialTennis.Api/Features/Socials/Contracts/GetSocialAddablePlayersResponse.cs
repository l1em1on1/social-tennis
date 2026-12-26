using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

public record GetSocialAddablePlayersResponse(IReadOnlyList<SocialAddablePlayer> Players, PageInfo Page);
