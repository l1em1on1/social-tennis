using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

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

        var day = GameNews.When(date, null);
        return new NotificationMessage(
            NotificationSubject.Coaching(sessionId, date),
            backOn ? $"{session.Name} is back on: {day}" : $"{session.Name} is off on {day}",
            backOn ? "Your coaching is back on" : "Your coaching is off",
            backOn
                ?
                [
                    $"{session.Name} at {session.ClubName} was off on {day}. Now it's on again, {GameNews.Times(session.StartTime, session.EndTime)}.",
                    "The answer you gave still stands, so change it if you need to.",
                ]
                : [$"There's no {session.Name} at {session.ClubName} on {day}."],
            new NotificationLink("See coaching", "/coaching"),
            []);
    }
}
