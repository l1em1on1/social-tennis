using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A League started, or moved to its next Stage, by a manager or by itself: raised for the Players on its ladder, who have
/// Games to arrange. <see cref="LeagueStageOpenedComposer"/> writes it.
/// </summary>
/// <param name="LeagueId">The League.</param>
/// <param name="StageId">The Stage that opened.</param>
public sealed record LeagueStageOpened(Guid LeagueId, Guid StageId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Leagues;
}
