using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Coaching.Contracts;

namespace SocialTennis.Api.Features.Coaching;

internal static class CoachingTimetable
{
    public static IOrderedQueryable<CoachingSession> Of(TennisDbContext db, IReadOnlyCollection<Guid> clubIds) =>
        db.CoachingSessions
            .Where(s => clubIds.Contains(s.ClubId) && s.RemovedAt == null)
            .OrderBy(s => s.Weekday)
            .ThenBy(s => s.StartTime)
            .ThenBy(s => s.Name)
            .ThenBy(s => s.Id);

    public static IOrderedQueryable<Coach> CoachesOf(TennisDbContext db, IReadOnlyCollection<Guid> clubIds) =>
        db.Coaches.Where(c => clubIds.Contains(c.ClubId)).OrderBy(c => c.Name).ThenBy(c => c.Id);

    public static CoachSummary Summary(Coach coach) => new(coach.Id, coach.Name, coach.Email, coach.About);

    public static Task<CoachingSession?> SessionAsync(TennisDbContext db, Guid clubId, Guid sessionId, CancellationToken cancellationToken) =>
        db.CoachingSessions.Include(s => s.Club)
            .SingleOrDefaultAsync(s => s.Id == sessionId && s.ClubId == clubId && s.RemovedAt == null, cancellationToken);

    public static void Apply(CoachingSession session, ICoachingSessionDetails details)
    {
        session.Name = details.Name.Trim();
        session.Audience = details.Audience;
        session.Weekday = details.Weekday;
        session.StartTime = details.StartTime;
        session.EndTime = details.EndTime;
        session.Places = details.Places;
        session.Note = TrimmedOrNull(details.Note);
    }

    public static string? TrimmedOrNull(string? text) => text?.Trim() is { Length: > 0 } trimmed ? trimmed : null;

    /// <summary>
    /// Moving to another day, or going, would leave them expecting it: called off first, its weeks tell them. One being
    /// held can't be called off any more, so it doesn't count.
    /// </summary>
    public static async Task<ProblemHttpResult?> PlayersInAsync(
        TennisDbContext db, CoachingSession session, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var zone = session.Club.TimeZone;
        var dates = CoachingWeeks.Upcoming(session, zone, now).Where(date => !CoachingWeeks.HasStarted(session, date, zone, now)).ToList();
        return await db.CoachingWeeks.AnyAsync(
            w => w.SessionId == session.Id && dates.Contains(w.Date) && w.CancelledAt == null && w.Players.Any(), cancellationToken)
            ? Refusals.Conflict(RefusalCode.CoachingPlayersIn, title: "Players are in for a week still to come.")
            : null;
    }

    public static ProblemHttpResult Started() => Refusals.Conflict(RefusalCode.SessionStarted, title: "The week has started.");
}
