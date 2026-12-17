using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>The envelope for <see cref="GetSocialInvitations"/> (ADR-0010): every member of the Social's Club, by name.</summary>
public record GetSocialInvitationsResponse(IReadOnlyList<SocialInvitee> Players, PageInfo Page);
