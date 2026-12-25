using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// A week of a Social opened for replies: raised for the Players it's for who haven't answered, the morning after by
/// <see cref="Jobs.TellOpenWeeksJob"/>, or at once when its manager opens it early.
/// <see cref="SocialWeekOpenedComposer"/> writes it.
/// </summary>
/// <param name="SocialId">The Social.</param>
/// <param name="Date">The week's date, in the Club's time zone.</param>
public sealed record SocialWeekOpened(Guid SocialId, DateOnly Date) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Socials;

    public override Guid? MutedWithSocial => SocialId;
}
