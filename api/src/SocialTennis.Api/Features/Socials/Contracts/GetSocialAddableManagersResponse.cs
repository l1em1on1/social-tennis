using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

public record GetSocialAddableManagersResponse(IReadOnlyList<SocialAddableManager> Managers, PageInfo Page);
