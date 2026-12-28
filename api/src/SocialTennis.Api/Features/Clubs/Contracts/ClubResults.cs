namespace SocialTennis.Api.Features.Clubs.Contracts;

public record ClubResults(int Results, IReadOnlyList<ClubEventTotal> Events, IReadOnlyList<ClubPlayerStats> Players);
