using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record SocialWeekCancelled(Guid SocialId, DateOnly Date, bool BackOn) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
