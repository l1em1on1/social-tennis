using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// CourtsToFill: how many the list filled before. None once there's a draw, whose empty places say.
/// </summary>
public sealed record SocialGap(Guid SocialId, DateOnly Date, int? CourtsToFill) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Managing;
}
