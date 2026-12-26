using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

public record GetSocialSessionsResponse(IReadOnlyList<SocialSessionSummary> Sessions, PageInfo Page);
