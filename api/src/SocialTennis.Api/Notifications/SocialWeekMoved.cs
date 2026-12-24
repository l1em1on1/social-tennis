using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A Social's manager changed when one of its weeks starts or ends, for that week or with the Social's usual times:
/// raised for the Players on that week's list. <see cref="SocialWeekMovedComposer"/> writes it.
/// </summary>
/// <param name="SocialId">The Social.</param>
/// <param name="Date">The week's date, in the Club's time zone.</param>
/// <param name="StartTime">When it starts now, there.</param>
/// <param name="EndTime">When it ends now, there.</param>
public sealed record SocialWeekMoved(Guid SocialId, DateOnly Date, TimeOnly StartTime, TimeOnly EndTime) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;
}
