using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Coaching.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Coaching;

/// <summary>
/// Only an In takes a place, and only one that's new is refused for want of one. A Player whose Level it's not for any more
/// can still say they're Out.
/// </summary>
public static class ReplyToCoachingWeek
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid sessionId,
        DateOnly date,
        Guid playerId,
        ReplyToCoachingWeekRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        await using var transaction = await CoachingLock.BeginForOwnPlayerAsync(db, sessionId, playerId, userId, cancellationToken);
        var now = clock.GetUtcNow();
        if (transaction is null
            || await ClubMembers.Active(db)
                .Where(m => m.ClubId == clubId && m.PlayerId == playerId && m.Player.UserId == userId)
                .Select(m => new { m.Level })
                .SingleOrDefaultAsync(cancellationToken) is not { } membership
            || await CoachingTimetable.SessionAsync(db, clubId, sessionId, cancellationToken) is not { } session
            || !CoachingWeeks.Upcoming(session, session.Club.TimeZone, now).Contains(date))
        {
            return TypedResults.NotFound();
        }

        if (!session.TakesReplies)
        {
            return Refusals.Conflict(RefusalCode.RepliesOff, title: "The session takes no replies.");
        }

        var week = await db.CoachingWeeks.Include(w => w.Replies)
            .SingleOrDefaultAsync(w => w.SessionId == sessionId && w.Date == date, cancellationToken);
        var answer = request.Answer;
        var reply = week?.Replies.SingleOrDefault(r => r.PlayerId == playerId);
        if (reply?.Answer == answer)
        {
            return TypedResults.NoContent();
        }

        if (CoachingWeeks.HasStarted(session, date, session.Club.TimeZone, now))
        {
            return CoachingTimetable.Started();
        }

        if (week?.CancelledAt is not null)
        {
            return Refusals.Conflict(RefusalCode.SessionCancelled, title: "The week is cancelled.");
        }

        if (!session.IsFor(membership.Level) && (reply is null || answer != SocialAnswer.Out))
        {
            return Refusals.Conflict(
                membership.Level is null ? RefusalCode.NoLevel : RefusalCode.OutsideLevels,
                title: "The session is for other levels.",
                detail: $"It's for levels {session.MinLevel} to {session.MaxLevel}.");
        }

        if (answer == SocialAnswer.In && week?.Replies.Count(r => r.Answer == SocialAnswer.In) >= session.Places)
        {
            return Refusals.Conflict(RefusalCode.WeekFull, title: "The week has no places left.");
        }

        if (week is null)
        {
            db.CoachingWeeks.Add(new CoachingWeek { SessionId = sessionId, Date = date });
        }

        if (reply is null)
        {
            reply = new CoachingReply { SessionId = sessionId, Date = date, PlayerId = playerId, ClubId = clubId };
            db.CoachingReplies.Add(reply);
        }

        reply.Answer = answer;
        reply.RepliedAt = now;
        if (answer != SocialAnswer.Out)
        {
            await CoachingFollows.FollowAsync(db, session, playerId, cancellationToken);
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
