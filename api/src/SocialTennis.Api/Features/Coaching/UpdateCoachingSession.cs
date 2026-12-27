using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Coaching.Contracts;

namespace SocialTennis.Api.Features.Coaching;

/// <summary>Fewer places than are taken turns nobody away: the week is full until enough drop out.</summary>
public static class UpdateCoachingSession
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid sessionId,
        UpdateCoachingSessionRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await CoachingLock.BeginAsync(db, sessionId, cancellationToken);
        if (await CoachingTimetable.SessionAsync(db, clubId, sessionId, cancellationToken) is not { } session)
        {
            return TypedResults.NotFound();
        }

        if (request.Weekday != session.Weekday
            && await CoachingTimetable.PlayersInAsync(db, session, clock.GetUtcNow(), cancellationToken) is { } refusal)
        {
            return refusal;
        }

        CoachingTimetable.Apply(session, request);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
