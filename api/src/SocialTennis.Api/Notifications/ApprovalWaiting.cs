using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record ApprovalWaiting(Guid ClubId, Guid PlayerId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Managing;
}
