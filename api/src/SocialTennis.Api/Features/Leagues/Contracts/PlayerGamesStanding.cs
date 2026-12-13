namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// The Player's line in their Division's Standings this Stage, in short: where they stand, as the ladder ranks them.
/// Not their place on the ladder: that changes only at the close, or by a Manager's move.
/// </summary>
/// <param name="Rank">1 for first. Teams the tie-breaks don't separate share one.</param>
/// <param name="Tied">Shares its rank with another Team.</param>
/// <param name="Of">How many the Division has: Teams, or in Foursomes Players.</param>
public record PlayerGamesStanding(int Rank, bool Tied, int Of);
