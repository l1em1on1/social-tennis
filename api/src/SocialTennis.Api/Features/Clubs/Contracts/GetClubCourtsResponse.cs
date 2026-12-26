using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>Every court of the Club, closed ones too.</summary>
public record GetClubCourtsResponse(IReadOnlyList<ClubCourt> Courts, PageInfo Page);
