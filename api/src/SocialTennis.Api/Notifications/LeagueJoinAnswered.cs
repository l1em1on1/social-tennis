using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record LeagueJoinAnswered(Guid LeagueId, Guid PlayerId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Leagues;
}
