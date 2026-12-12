using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager makes a week's draw, or makes it again, from the week's places: who is playing, in list order. The
/// rounds are the week's length divided by its round, in the week's format (<see cref="Domain.SocialRounds"/>). Made
/// again, it starts over from the list, keeping its order and the manager's moves on it; only swaps in the draw go. The
/// same list always gives the same draw.
/// </summary>
/// <remarks>
/// As for replies, only while the week is open, until it starts: a week not open yet is a 409 <c>session-not-open</c>,
/// a cancelled one <c>session-off</c>, one started <c>session-started</c>, and an ended Social <c>social-ended</c>. A
/// week whose every court is closed has nothing to draw: a 409 <c>no-courts</c>. With nobody placed yet (fewer than a
/// court's worth In), a 409 <c>too-few-to-draw</c>.
/// </remarks>
public static class MakeSocialDraw
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialSchedule.LockAsync(db, socialId, cancellationToken);
        var schedule = await SocialSchedule.LoadAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        if (schedule?.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        if (SocialDrawing.MakeClosed(schedule, week) is { } closed)
        {
            return closed;
        }

        if (await SocialDrawing.MakeAsync(db, schedule.Social, week, now, cancellationToken) is { } refused)
        {
            return refused;
        }

        schedule.KeepOpen(db, now);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
