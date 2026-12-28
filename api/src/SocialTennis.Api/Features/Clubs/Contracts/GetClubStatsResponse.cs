namespace SocialTennis.Api.Features.Clubs.Contracts;

public record GetClubStatsResponse(string Name, int Results, int Games, IReadOnlyList<ClubPlayerStats> Players);
