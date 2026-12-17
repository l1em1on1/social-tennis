using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>The envelope for <see cref="GetClubMembers"/> (ADR-0010).</summary>
public record GetClubMembersResponse(IReadOnlyList<ClubMember> Members, PageInfo Page);
