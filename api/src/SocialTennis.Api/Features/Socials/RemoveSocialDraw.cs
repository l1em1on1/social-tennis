using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager takes a week's draw away, with its places and games: when too few are left to make it again, so
/// its empty places would wait for names that aren't coming, or when it was made too soon. The list stays as it is. Nobody
/// is told, but the news of who was playing goes. A week with no draw changes nothing.
/// </summary>
/// <remarks>
/// As making it, only while the week is open, until it starts: a week not open yet is a 409 <c>session-not-open</c>, a
/// cancelled one <c>session-off</c>, one started <c>session-started</c> (its manager swaps names then), and an ended
/// Social <c>social-ended</c>.
/// </remarks>
public static class RemoveSocialDraw
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialLock.BeginAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        var schedule = await SocialSchedule.LoadAsync(db, socialId, WeekRows.Around(now, date), cancellationToken);
        if (schedule?.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        if (SocialDrawing.RemoveClosed(schedule, week) is { } closed)
        {
            return closed;
        }

        var places = await DrawnPlaces.BeforeAsync(db, schedule, now, cancellationToken);
        schedule.KeepOpen(db, now);
        await db.SaveChangesAsync(cancellationToken);
        // Its places and games go with it (cascade).
        await db.SocialDraws.Where(d => d.SocialId == socialId && d.Date == date).ExecuteDeleteAsync(cancellationToken);
        await places.TakeBackAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
