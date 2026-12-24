using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A Social's manager cancelled one of its weeks, or brought a cancelled one back: raised by either, for the Players
/// on that week's list. <see cref="SocialWeekCancelledComposer"/> writes it.
/// </summary>
/// <param name="SocialId">The Social.</param>
/// <param name="Date">The week's date, in the Club's time zone.</param>
/// <param name="BackOn">It was cancelled, and is on again.</param>
public sealed record SocialWeekCancelled(Guid SocialId, DateOnly Date, bool BackOn) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
