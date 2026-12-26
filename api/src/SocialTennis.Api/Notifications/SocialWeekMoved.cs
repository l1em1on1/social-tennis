using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record SocialWeekMoved(Guid SocialId, DateOnly Date, TimeOnly StartTime, TimeOnly EndTime) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
