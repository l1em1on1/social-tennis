namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>A Player on a Game's side: one who plays it (#11), shown as "Sam Lee, sub for Alex Hart" when they stand in.</summary>
/// <param name="Withdrawn">Their Team has withdrawn from the League (#21). In Foursomes, only the Player who left: their partner for the Game hasn't.</param>
/// <param name="SubForPlayerId">As a Substitute (#11), the regular Player they stand in for; null for a regular.</param>
/// <param name="SubFor">That regular's name; null for a regular.</param>
public record GamePlayer(Guid PlayerId, string Name, bool Withdrawn = false, Guid? SubForPlayerId = null, string? SubFor = null);
