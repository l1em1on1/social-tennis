using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>One User's Players, waiting again without having left: raised once for each User.</summary>
public sealed record SocialPlaceLost(Guid SocialId, DateOnly Date, IReadOnlyList<Guid> PlayerIds) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
