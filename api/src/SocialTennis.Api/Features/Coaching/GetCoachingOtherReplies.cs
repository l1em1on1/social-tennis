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
        var outs = (await db.CoachingReplies
                .Where(r => r.SessionId == sessionId && dates.Contains(r.Date) && r.Answer == SocialAnswer.Out)
                .OrderBy(r => r.Membership.Player.Name)
                .ThenBy(r => r.PlayerId)
                .Select(r => new { r.Date, Player = new NamedPlayer(r.PlayerId, r.Membership.Player.Name) })
                .ToListAsync(cancellationToken))
            .ToLookup(r => r.Date, r => r.Player);
        return TypedResults.Ok(new GetCoachingOtherRepliesResponse([.. dates.Select(date => new CoachingWeekOtherReplies(date, [.. outs[date]]))]));
    }
}
