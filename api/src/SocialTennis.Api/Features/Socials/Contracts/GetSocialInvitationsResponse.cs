using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

public record GetSocialInvitationsResponse(IReadOnlyList<SocialInvitee> Players, PageInfo Page);
