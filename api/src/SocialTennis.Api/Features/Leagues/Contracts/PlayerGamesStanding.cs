namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>Not their place on the ladder, which changes only at the close, or by a Manager's move.</summary>
public record PlayerGamesStanding(int Rank, bool Tied, int Of);
