using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>Everyone named said yes.</summary>
public sealed record ChallengeOn(Guid ChallengeId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
