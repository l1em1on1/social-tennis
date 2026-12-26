using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Coaching;

public static class LeaveCoachingWeek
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
        await using var transaction = await CoachingLock.BeginForOwnPlayerAsync(db, sessionId, playerId, user.UserId(), cancellationToken);
        if (transaction is null || await CoachingTimetable.SessionAsync(db, clubId, sessionId, cancellationToken) is not { } session)
        {
            return TypedResults.NotFound();
        }

        if (CoachingWeeks.HasStarted(session, date, session.Club.TimeZone, clock.GetUtcNow()))
        {
            return CoachingTimetable.Started();
        }

        await db.CoachingPlaces
            .Where(p => p.SessionId == sessionId && p.Date == date && p.PlayerId == playerId)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
