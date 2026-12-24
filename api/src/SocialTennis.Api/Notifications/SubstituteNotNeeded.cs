using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A Substitute doesn't stand in for a League Game any more: another was named, or the regular Player, or a new
/// partner, plays it after all. Raised by each of those, for the Substitute. <see cref="SubstituteNotNeededComposer"/>
/// writes it.
/// </summary>
/// <param name="GameId">The Game.</param>
/// <param name="SubstituteId">The Player who was to stand in.</param>
public sealed record SubstituteNotNeeded(Guid GameId, Guid SubstituteId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
