using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A League Game has its Score, or a new one: raised by whatever enters or changes it, for its other Players, so they
/// can spot a mistake. <see cref="GameScoredComposer"/> writes it.
/// </summary>
/// <param name="GameId">The Game.</param>
/// <param name="Version">The Score's, as entered or changed: once it has another, this isn't news.</param>
/// <param name="ById">The Player who entered or changed it; none for a Manager.</param>
/// <param name="Changed">It had one before.</param>
public sealed record GameScored(Guid GameId, uint Version, Guid? ById, bool Changed) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Games;
}
