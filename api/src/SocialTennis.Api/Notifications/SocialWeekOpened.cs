using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>The first of a Social anyone can join announces it, to more than its followers.</summary>
public sealed record SocialWeekOpened(Guid SocialId, DateOnly Date, bool Announces = false) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
