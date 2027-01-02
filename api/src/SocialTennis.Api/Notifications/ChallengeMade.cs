using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record ChallengeMade(Guid ChallengeId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
