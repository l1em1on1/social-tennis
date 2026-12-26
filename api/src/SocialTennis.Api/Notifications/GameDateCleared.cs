using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record GameDateCleared(Guid GameId, Guid ClearedById, DateOnly Date, TimeOnly? StartTime) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
