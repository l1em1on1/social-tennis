using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// The same list always gives the same draw. Made again, it keeps the manager's moves on the list, and loses the swaps
/// in the draw.
/// </summary>
public static class MakeSocialDraw
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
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

        if (SocialDrawing.MakeClosed(schedule, week) is { } closed)
        {
            return closed;
        }

        var places = await DrawnPlaces.BeforeAsync(db, schedule, now, cancellationToken);
        if (await SocialDrawing.MakeAsync(db, schedule.Social, week, now, cancellationToken) is { } refused)
        {
            return refused;
        }

        schedule.KeepOpen(db, now);
        await db.SaveChangesAsync(cancellationToken);
        await places.CommitAsync(transaction, notifier, user, cancellationToken);
        return TypedResults.NoContent();
    }
}
