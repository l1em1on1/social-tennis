using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Coaching;

internal static class CoachingCancellation
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> SetAsync(
        TennisDbContext db,
        Notifier notifier,
        ClaimsPrincipal user,
        Guid clubId,
        Guid sessionId,
        DateOnly date,
        bool cancelled,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        await using var transaction = await CoachingLock.BeginAsync(db, sessionId, cancellationToken);
        if (await CoachingTimetable.SessionAsync(db, clubId, sessionId, cancellationToken) is not { } session
            || !CoachingWeeks.Upcoming(session, session.Club.TimeZone, now).Contains(date))
        {
            return TypedResults.NotFound();
        }

        if (CoachingWeeks.HasStarted(session, date, session.Club.TimeZone, now))
        {
            return CoachingTimetable.Started();
        }

        var week = await db.CoachingWeeks.Include(w => w.Replies)
            .SingleOrDefaultAsync(w => w.SessionId == sessionId && w.Date == date, cancellationToken);
        if (week?.CancelledAt is not null == cancelled)
        {
            return TypedResults.NoContent();
        }

        if (week is null)
        {
            week = new CoachingWeek { SessionId = sessionId, Date = date };
            db.CoachingWeeks.Add(week);
        }

        week.CancelledAt = cancelled ? now : null;
        await db.SaveChangesAsync(cancellationToken);
        // Whoever made the change may hear nothing new, so nothing would replace the news of theirs.
        await db.UserNotifications
            .Where(n => n.CoachingSessionId == sessionId && n.WeekDate == date)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        notifier.Raise(
            new CoachingWeekCancelled(sessionId, date, BackOn: !cancelled),
            NotificationAudience.HoldersOf(week.Replies.Where(r => r.Answer != SocialAnswer.Out).Select(r => r.PlayerId), clubId, user.UserId(), asManager: true));
        return TypedResults.NoContent();
    }
}
