using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class CoachingWeekCancelledComposer(TennisDbContext db) : NotificationComposer<CoachingWeekCancelled>
{
    public override async Task<NotificationMessage?> ComposeAsync(CoachingWeekCancelled cancelled, CancellationToken cancellationToken)
    {
        var (sessionId, date, backOn) = cancelled;
        var session = await db.CoachingWeeks
            .Where(w => w.SessionId == sessionId && w.Date == date && w.CancelledAt == null == backOn)
            .Select(w => new { w.Session.Name, ClubName = w.Session.Club.Name, w.Session.StartTime, w.Session.EndTime })
            .SingleOrDefaultAsync(cancellationToken);
        if (session is null)
        {
            return null;
        }

        return NotificationMessage.Of(
            backOn
                ? CoachingWords.WeekBackOn(session.Name, session.ClubName, date, session.StartTime, session.EndTime)
                : CoachingWords.WeekOff(session.Name, session.ClubName, date),
            NotificationSubject.Coaching(sessionId, date),
            "/coaching");
    }
}
