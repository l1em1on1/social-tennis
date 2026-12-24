using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Someone left a Social's week, and the list no longer fills a court it did, or the draw has an empty place: raised for
/// those who run the Social. <see cref="SocialGapComposer"/> writes it.
/// </summary>
/// <param name="SocialId">The Social.</param>
/// <param name="Date">The week's date, in the Club's time zone.</param>
/// <param name="InsToFill">Before the draw, how many must be In to fill that court again. None once there's a draw: its empty places say.</param>
public sealed record SocialGap(Guid SocialId, DateOnly Date, int? InsToFill) : Notification
{
    public override NotificationGroups Group => NotificationGroups.Managing;
}
