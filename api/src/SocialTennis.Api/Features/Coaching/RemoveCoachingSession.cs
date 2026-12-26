using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Coaching;

public static class RemoveCoachingSession
{
    public static async Task<Results<NoContent, ProblemHttpResult>> HandleAsync(
        Guid clubId, Guid sessionId, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        await using var transaction = await CoachingLock.BeginAsync(db, sessionId, cancellationToken);
        if (await CoachingTimetable.SessionAsync(db, clubId, sessionId, cancellationToken) is not { } session)
        {
            return TypedResults.NoContent();
        }

        var now = clock.GetUtcNow();
        if (await CoachingTimetable.PlayersInAsync(db, session, now, cancellationToken) is { } refusal)
        {
            return refusal;
        }

        session.RemovedAt = now;
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
