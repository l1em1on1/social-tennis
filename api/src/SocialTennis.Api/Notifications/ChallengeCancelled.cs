using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record ChallengeCancelled(Guid ChallengeId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
