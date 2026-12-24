using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Someone was named to stand in for a regular Player in a League Game: raised by naming them, for the Substitute.
/// <see cref="SubstituteNamedComposer"/> writes it.
/// </summary>
/// <param name="GameId">The Game.</param>
/// <param name="SubstituteId">The Player who stands in.</param>
/// <param name="ReplacedPlayerId">The regular they stand in for.</param>
public sealed record SubstituteNamed(Guid GameId, Guid SubstituteId, Guid ReplacedPlayerId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
