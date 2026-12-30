using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Coaching.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Coaching;

/// <summary>For one session, apart from <see cref="GetClubCoaching"/>: No reply can be most of the Club, for each week.</summary>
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
        var members = await ClubMembers.Active(db)
            .Where(m => m.ClubId == clubId)
            .OrderBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Select(m => new { m.Level, Player = new NamedPlayer(m.PlayerId, m.Player.Name) })
            .ToListAsync(cancellationToken);
        var weeks = await db.CoachingWeeks
            .Where(w => w.SessionId == sessionId && dates.Contains(w.Date))
            .Select(w => new
            {
                w.Date,
                Cancelled = w.CancelledAt != null,
                Replies = w.Replies.Select(r => new { r.PlayerId, r.Answer }).ToList(),
            })
            .ToDictionaryAsync(w => w.Date, cancellationToken);

        CoachingWeekOtherReplies Week(DateOnly date)
        {
            var saved = weeks.GetValueOrDefault(date);
            var answers = saved?.Replies.ToDictionary(r => r.PlayerId, r => r.Answer) ?? [];
            return new CoachingWeekOtherReplies(
                date,
                [.. members.Where(m => answers.TryGetValue(m.Player.Id, out var said) && said == SocialAnswer.Out).Select(m => m.Player)],
                saved?.Cancelled == true
                    ? []
                    : [.. members.Where(m => session.IsFor(m.Level) && !answers.ContainsKey(m.Player.Id)).Select(m => m.Player)]);
        }

        return TypedResults.Ok(new GetCoachingOtherRepliesResponse([.. dates.Select(Week)]));
    }
}
