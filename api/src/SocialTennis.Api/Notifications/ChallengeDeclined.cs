using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record ChallengeDeclined(Guid ChallengeId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
