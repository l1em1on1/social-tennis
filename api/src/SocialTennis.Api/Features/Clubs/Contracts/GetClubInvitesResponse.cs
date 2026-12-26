using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Clubs.Contracts;

public record GetClubInvitesResponse(IReadOnlyList<ClubInviteSummary> Invites, PageInfo Page);
