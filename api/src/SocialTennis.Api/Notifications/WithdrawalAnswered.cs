using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record WithdrawalAnswered(Guid RequestId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Leagues;
}
