using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Coaching;

public static class JoinCoachingWeek
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid sessionId,
        DateOnly date,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        await using var transaction = await CoachingLock.BeginForOwnPlayerAsync(db, sessionId, playerId, userId, cancellationToken);
        var now = clock.GetUtcNow();
        if (transaction is null
            || !await ClubMembers.Active(db).AnyAsync(m => m.ClubId == clubId && m.PlayerId == playerId && m.Player.UserId == userId, cancellationToken)
            || await CoachingTimetable.SessionAsync(db, clubId, sessionId, cancellationToken) is not { } session
            || !CoachingWeeks.Upcoming(session, session.Club.TimeZone, now).Contains(date))
        {
            return TypedResults.NotFound();
        }

        var week = await db.CoachingWeeks.Include(w => w.Players)
            .SingleOrDefaultAsync(w => w.SessionId == sessionId && w.Date == date, cancellationToken);
        if (week?.Players.Any(p => p.PlayerId == playerId) == true)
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

        if (week?.Players.Count >= session.Places)
        {
            return Refusals.Conflict(RefusalCode.WeekFull, title: "The week has no places left.");
        }

        if (week is null)
        {
            db.CoachingWeeks.Add(new CoachingWeek { SessionId = sessionId, Date = date });
        }

        db.CoachingPlaces.Add(new CoachingPlace { SessionId = sessionId, Date = date, PlayerId = playerId, ClubId = clubId, SaidAt = now });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
