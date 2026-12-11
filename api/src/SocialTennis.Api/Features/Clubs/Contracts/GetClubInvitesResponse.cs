using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>The envelope for <see cref="GetClubInvites"/> (ADR-0012).</summary>
public record GetClubInvitesResponse(IReadOnlyList<ClubInviteSummary> Invites, PageInfo Page);
