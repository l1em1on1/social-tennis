namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>Withdrawn, in Foursomes, is only of the Player who left: their partner for the Game hasn't.</summary>
public record GamePlayer(Guid PlayerId, string Name, bool Withdrawn = false, Guid? SubForPlayerId = null, string? SubFor = null);
