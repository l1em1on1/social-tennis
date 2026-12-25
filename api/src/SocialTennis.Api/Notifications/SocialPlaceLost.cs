using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Players had a place in the draw of a Social's week, and wait for one again without leaving: a manager gave it to
/// someone else, or made the draw again with fewer. Raised once for each User holding any of them.
/// <see cref="SocialPlaceLostComposer"/> writes it.
/// </summary>
/// <param name="SocialId">The Social.</param>
/// <param name="Date">The week's date, in the Club's time zone.</param>
/// <param name="PlayerIds">The Players back on the waiting list, all held by one User.</param>
public sealed record SocialPlaceLost(Guid SocialId, DateOnly Date, IReadOnlyList<Guid> PlayerIds) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
