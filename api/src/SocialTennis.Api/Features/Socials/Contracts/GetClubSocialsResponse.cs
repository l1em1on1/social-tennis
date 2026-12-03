using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>The envelope for <see cref="GetClubSocials"/> (ADR-0012): every Social of the Club, running ones first.</summary>
public record GetClubSocialsResponse(IReadOnlyList<ClubSocial> Socials, PageInfo Page);
