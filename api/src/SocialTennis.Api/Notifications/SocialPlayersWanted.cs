using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record SocialPlayersWanted(Guid SocialId, DateOnly Date) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;

    public override Guid? MutedWithSocial => SocialId;
}
