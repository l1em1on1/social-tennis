namespace SocialTennis.Api.Features.Leagues.Contracts;

public record PlayerLeaguePlace(int Division, IReadOnlyList<PlayerLeagueOpponent> Opponents);
