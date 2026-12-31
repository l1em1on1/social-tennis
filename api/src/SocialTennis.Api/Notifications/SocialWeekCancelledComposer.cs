using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class SocialWeekCancelledComposer(TennisDbContext db) : NotificationComposer<SocialWeekCancelled>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialWeekCancelled cancelled, CancellationToken cancellationToken)
    {
        var (socialId, date, backOn) = cancelled;
        var week = await db.SocialSessions
            .Where(w => w.SocialId == socialId && w.Date == date && w.Social.EndedAt == null && w.CancelledAt == null == backOn)
            .Select(w => new
            {
                w.Social.Name,
                ClubName = w.Social.Club.Name,
                // A week's own times go as a pair (SocialWeeks.SetOwn).
                StartTime = w.StartTime ?? w.Social.StartTime,
                EndTime = w.EndTime ?? w.Social.EndTime,
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (week is null)
        {
            return null;
        }

        return NotificationMessage.Of(
            backOn
                ? SocialWords.WeekBackOn(week.Name, week.ClubName, date, week.StartTime, week.EndTime)
                : SocialWords.WeekOff(week.Name, week.ClubName, date),
            NotificationSubject.Week(socialId, date),
            SocialPlaceNews.PathTo(socialId, date));
    }
}
