using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Clubs.Contracts;

public record GetClubMembersResponse(IReadOnlyList<ClubMember> Members, PageInfo Page, IReadOnlyList<FormerGuestPlayer> FormerGuestPlayers);
