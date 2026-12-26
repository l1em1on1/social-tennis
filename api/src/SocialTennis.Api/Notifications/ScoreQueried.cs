using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>Version is the confirmation's: a later answer, or a Manager's word, makes this out of date.</summary>
public sealed record ScoreQueried(Guid GameId, uint Version, Guid ById) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
