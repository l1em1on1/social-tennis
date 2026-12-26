using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>One User's Players: raised once for each User.</summary>
public sealed record SocialPlaceGiven(Guid SocialId, DateOnly Date, IReadOnlyList<Guid> PlayerIds) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
