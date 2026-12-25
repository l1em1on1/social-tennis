using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Players have a place in the draw of a Social's week, and had none: the draw was made, or a manager gave them one.
/// Raised once for each User holding any of them. <see cref="SocialPlaceGivenComposer"/> writes it.
/// </summary>
/// <param name="SocialId">The Social.</param>
/// <param name="Date">The week's date, in the Club's time zone.</param>
/// <param name="PlayerIds">The Players given a place, all held by one User.</param>
public sealed record SocialPlaceGiven(Guid SocialId, DateOnly Date, IReadOnlyList<Guid> PlayerIds) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
