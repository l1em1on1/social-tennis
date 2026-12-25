using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A manager answered a Player's request to join a League: raised for the User who asked.
/// <see cref="LeagueJoinAnsweredComposer"/> writes it.
/// </summary>
/// <param name="LeagueId">The League.</param>
/// <param name="PlayerId">The Player who asked.</param>
public sealed record LeagueJoinAnswered(Guid LeagueId, Guid PlayerId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Leagues;
}
