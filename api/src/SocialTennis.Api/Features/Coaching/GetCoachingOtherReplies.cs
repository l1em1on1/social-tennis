using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Coaching.Contracts;

namespace SocialTennis.Api.Features.Coaching;

/// <summary>Those the timetable (<see cref="GetClubCoaching"/>) leaves out, which only whoever runs the coaching may see (ADR-0024).</summary>
public static class GetCoachingOtherReplies
{
    public static async Task<Results<Ok<GetCoachingOtherRepliesResponse>, NotFound>> HandleAsync(
        Guid clubId, Guid sessionId, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        if (await CoachingTimetable.SessionAsync(db, clubId, sessionId, cancellationToken) is not { } session)
        {
            return TypedResults.NotFound();
        }

        if (!session.TakesReplies)
        {
            return TypedResults.Ok(new GetCoachingOtherRepliesResponse([]));
        }

        var dates = CoachingWeeks.Upcoming(session, session.Club.TimeZone, clock.GetUtcNow()).ToList();
        var replies = (await db.CoachingReplies
                .Where(r => r.SessionId == sessionId && dates.Contains(r.Date))
                .OrderBy(r => r.Membership.Player.Name)
                .ThenBy(r => r.PlayerId)
                .Select(r => new { r.Date, r.Answer, Player = new NamedPlayer(r.PlayerId, r.Membership.Player.Name) })
                .ToListAsync(cancellationToken))
            .ToLookup(r => r.Date);
        var cancelled = await db.CoachingWeeks
            .Where(w => w.SessionId == sessionId && dates.Contains(w.Date) && w.CancelledAt != null)
            .Select(w => w.Date)
            .ToListAsync(cancellationToken);
        var followers = (await db.CoachingFollows
                .Where(f => f.SessionId == sessionId && f.Following && f.Membership.Status == ClubMembershipStatus.Active)
                .OrderBy(f => f.Membership.Player.Name)
                .ThenBy(f => f.PlayerId)
                .Select(f => new { f.Membership.Level, Player = new NamedPlayer(f.PlayerId, f.Membership.Player.Name) })
                .ToListAsync(cancellationToken))
            .Where(f => session.IsFor(f.Level))
            .Select(f => f.Player)
            .ToList();

        CoachingWeekOtherReplies Week(DateOnly date)
        {
            var said = replies[date].Select(r => r.Player.Id).ToHashSet();
            return new CoachingWeekOtherReplies(
                date,
                [.. replies[date].Where(r => r.Answer == SocialAnswer.Out).Select(r => r.Player)],
                cancelled.Contains(date) ? [] : [.. followers.Where(p => !said.Contains(p.Id))]);
        }

        return TypedResults.Ok(new GetCoachingOtherRepliesResponse([.. dates.Select(Week)]));
    }
}
