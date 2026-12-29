namespace SocialTennis.Api.Contracts;

public record StatsResponse(string Name, int Results, int Games, IReadOnlyList<PlayerStats> Players);
