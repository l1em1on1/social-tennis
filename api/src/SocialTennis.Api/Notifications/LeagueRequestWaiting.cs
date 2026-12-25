using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A Player asked to join a League, or to withdraw their Team from it, and waits for a manager's answer: raised for those who
/// run it. <see cref="LeagueRequestWaitingComposer"/> writes it.
/// </summary>
/// <param name="LeagueId">The League.</param>
/// <param name="PlayerId">The Player asking.</param>
public sealed record LeagueRequestWaiting(Guid LeagueId, Guid PlayerId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Managing;
}
