using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record LeagueStageOpened(Guid LeagueId, Guid StageId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Leagues;
}
