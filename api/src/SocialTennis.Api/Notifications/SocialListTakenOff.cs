using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record SocialListTakenOff(Guid SocialId, DateOnly Date, Guid PlayerId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
