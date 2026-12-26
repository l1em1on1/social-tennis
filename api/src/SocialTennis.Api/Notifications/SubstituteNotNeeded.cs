using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record SubstituteNotNeeded(Guid GameId, Guid SubstituteId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
