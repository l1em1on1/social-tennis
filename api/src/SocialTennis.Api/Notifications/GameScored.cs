using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record GameScored(Guid GameId, uint Version, Guid? ById, bool Changed) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
