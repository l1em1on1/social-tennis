using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

public sealed record ClubJoinAnswered(Guid ClubId, Guid PlayerId, bool LetIn) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Leagues;
}
