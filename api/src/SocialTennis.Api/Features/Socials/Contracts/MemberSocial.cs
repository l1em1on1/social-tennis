namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// The one list element that nests a single-item response: ADR-0010 names the exception. Week is null once the Social
/// has ended.
/// </summary>
public record MemberSocial(ClubSocial Social, GetSocialSessionResponse? Week);
