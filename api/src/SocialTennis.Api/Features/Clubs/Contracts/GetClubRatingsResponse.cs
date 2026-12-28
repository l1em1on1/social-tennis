using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Clubs.Contracts;

public record GetClubRatingsResponse(string Name, IReadOnlyList<RatedClubPlayer> Players, PageInfo Page);
