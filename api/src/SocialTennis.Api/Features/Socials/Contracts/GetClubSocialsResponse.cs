using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

public record GetClubSocialsResponse(IReadOnlyList<ClubSocial> Socials, PageInfo Page);
