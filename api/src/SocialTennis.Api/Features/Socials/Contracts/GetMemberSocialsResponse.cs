using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

public record GetMemberSocialsResponse(IReadOnlyList<MemberClubSocials> Clubs, PageInfo Page);
