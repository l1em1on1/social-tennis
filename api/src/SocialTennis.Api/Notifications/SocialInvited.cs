using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record SocialInvited(Guid SocialId, Guid PlayerId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
