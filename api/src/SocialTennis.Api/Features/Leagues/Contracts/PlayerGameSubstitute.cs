namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>Someone standing in in one of a Player's Games (#11): "Sam Lee, sub for Alex Hart".</summary>
/// <param name="Name">Who plays.</param>
/// <param name="SubFor">The regular Player they stand in for: the Player themselves, a partner or an opponent.</param>
public record PlayerGameSubstitute(string Name, string SubFor);
