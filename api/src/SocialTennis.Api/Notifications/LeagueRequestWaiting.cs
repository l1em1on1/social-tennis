using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record LeagueRequestWaiting(Guid LeagueId, Guid PlayerId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Managing;
}
