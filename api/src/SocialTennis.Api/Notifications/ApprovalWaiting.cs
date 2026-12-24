using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Someone asked for their Player to join a Club, and waits for a manager's answer: raised for those who can give it.
/// <see cref="ApprovalWaitingComposer"/> writes it.
/// </summary>
/// <param name="ClubId">The Club.</param>
/// <param name="PlayerId">The Player asking.</param>
public sealed record ApprovalWaiting(Guid ClubId, Guid PlayerId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Managing;
}
