namespace SocialTennis.Api.Features.Leagues.Contracts;

public record PlayerLeagueOpponent(Guid TeamId, IReadOnlyList<string> Names);
