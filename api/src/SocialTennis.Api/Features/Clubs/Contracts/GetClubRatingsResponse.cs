namespace SocialTennis.Api.Features.Clubs.Contracts;

public record GetClubRatingsResponse(string Name, IReadOnlyList<ClubRatingRow> Players);
