using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>The envelope for <see cref="GetClubCourts"/> (ADR-0012): every court of the Club, by number, disabled ones too.</summary>
public record GetClubCourtsResponse(IReadOnlyList<ClubCourt> Courts, PageInfo Page);
