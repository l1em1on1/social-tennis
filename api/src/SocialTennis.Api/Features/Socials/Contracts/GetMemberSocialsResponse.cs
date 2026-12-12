using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>The envelope for <see cref="GetMemberSocials"/> (ADR-0012): each Club the User's Players are in, by name.</summary>
public record GetMemberSocialsResponse(IReadOnlyList<MemberClubSocials> Clubs, PageInfo Page);
