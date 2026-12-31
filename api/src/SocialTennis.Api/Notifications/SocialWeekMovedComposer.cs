using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class SocialWeekMovedComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<SocialWeekMoved>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialWeekMoved moved, CancellationToken cancellationToken)
    {
        var (socialId, date, startTime, endTime) = moved;
        var now = clock.GetUtcNow();
        if (await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken) is not { Social.EndedAt: null } schedule
            || schedule.Weeks.Week(date, now) is not { Status: SocialSessionStatus.Open or SocialSessionStatus.Upcoming } week
            || (week.Settings.StartTime, week.Settings.EndTime) != (startTime, endTime))
        {
            return null;
        }

        var social = schedule.Social;
        return NotificationMessage.Of(
            SocialWords.WeekMoved(social.Name, social.Club.Name, date, startTime, endTime),
            NotificationSubject.Week(socialId, date),
            SocialPlaceNews.PathTo(socialId, date));
    }
}
