using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Coaching.Contracts;

namespace SocialTennis.Api.Features.Coaching;

public static class GetClubCoaching
{
    public static async Task<Results<Ok<GetClubCoachingResponse>, NotFound>> HandleAsync(
        Guid clubId, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        var timeZone = await db.Clubs.Where(c => c.Id == clubId).Select(c => c.TimeZone).SingleOrDefaultAsync(cancellationToken);
        if (timeZone is null)
        {
            return TypedResults.NotFound();
        }

        var now = clock.GetUtcNow();
        var sessions = await CoachingTimetable.Of(db, [clubId]).AsNoTracking().ToListAsync(cancellationToken);
        var coaches = await CoachingTimetable.CoachesOf(db, [clubId]).AsNoTracking().ToListAsync(cancellationToken);
        var from = ClubCalendar.DateOf(now, timeZone);
        var weeks = await db.CoachingWeeks
            .Where(w => w.Session.ClubId == clubId && w.Session.RemovedAt == null && w.Date >= from)
            .Select(w => new
            {
                w.SessionId,
                w.Date,
                Cancelled = w.CancelledAt != null,
                Coming = w.Replies
                    .Where(r => r.Answer != SocialAnswer.Out)
                    .OrderBy(r => r.RepliedAt)
                    .ThenBy(r => r.PlayerId)
                    .Select(r => new { r.Answer, Player = new NamedPlayer(r.PlayerId, r.Membership.Player.Name) })
                    .ToList(),
            })
            .ToDictionaryAsync(w => (w.SessionId, w.Date), cancellationToken);

        ManagedCoachingWeek Week(CoachingSession session, DateOnly date)
        {
            var saved = weeks.GetValueOrDefault((session.Id, date));
            var coming = (saved?.Coming ?? []).ToLookup(r => r.Answer, r => r.Player);
            return new ManagedCoachingWeek(
                date,
                saved?.Cancelled == true,
                CoachingWeeks.HasStarted(session, date, timeZone, now),
                [.. coming[SocialAnswer.In]],
                [.. coming[SocialAnswer.Maybe]]);
        }

        return TypedResults.Ok(new GetClubCoachingResponse(
            [
                .. sessions.Select(s => new ManagedCoachingSession(
                    s.Id, s.Name, s.Audience, s.Weekday, s.StartTime, s.EndTime, s.Places, s.Note, s.MinLevel, s.MaxLevel, s.TakesReplies,
                    [.. CoachingWeeks.Upcoming(s, timeZone, now).Select(date => Week(s, date))])),
            ],
            [.. coaches.Select(CoachingTimetable.Summary)]));
    }
}
