using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A manager took a Player off the list of a Social's week, before its draw or after: raised for that Player.
/// <see cref="SocialListTakenOffComposer"/> writes it.
/// </summary>
/// <param name="SocialId">The Social.</param>
/// <param name="Date">The week's date, in the Club's time zone.</param>
/// <param name="PlayerId">The Player taken off.</param>
public sealed record SocialListTakenOff(Guid SocialId, DateOnly Date, Guid PlayerId) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
