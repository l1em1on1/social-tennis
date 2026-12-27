using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record CoachingWeekCancelled(Guid SessionId, DateOnly Date, bool BackOn) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
