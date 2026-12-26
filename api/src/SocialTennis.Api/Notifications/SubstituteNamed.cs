using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record SubstituteNamed(Guid GameId, Guid SubstituteId, Guid ReplacedPlayerId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
