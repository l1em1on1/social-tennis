namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>Someone standing in in one of a Player's Games (#11): "Sam Lee, sub for Alex Hart".</summary>
/// <param name="Name">Who plays.</param>
/// <param name="SubForPlayerId">The regular Player they stand in for, so Home can tell when it's the Player themselves.</param>
/// <param name="SubFor">That Player's name: the Player themselves, a partner or an opponent.</param>
public record PlayerGameSubstitute(string Name, Guid SubForPlayerId, string SubFor);
