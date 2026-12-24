using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A Player cleared the Date a League Game's Players had agreed: raised by arranging the Game, for its other Players.
/// <see cref="GameDateClearedComposer"/> writes it.
/// </summary>
/// <param name="GameId">The Game.</param>
/// <param name="ClearedById">The Player who cleared it.</param>
/// <param name="Date">The Date it was on, in the Club's time zone.</param>
/// <param name="StartTime">When it was to start that day, on the Club's clock; none for a Date without one.</param>
public sealed record GameDateCleared(Guid GameId, Guid ClearedById, DateOnly Date, TimeOnly? StartTime) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
