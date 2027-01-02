using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>For the side asked to confirm it: a first score, a correction, or the other side's own version.</summary>
public sealed record ChallengeScoreEntered(Guid ChallengeId, uint Version) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
