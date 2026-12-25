using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager makes a week's draw, or makes it again, from the week's places: who is playing, in list order. The
/// rounds are the week's length divided by its round, in the week's format (<see cref="Domain.SocialRounds"/>). Made
/// again, it starts over from the list, keeping its order and the manager's moves on it; only swaps in the draw go. The
/// same list always gives the same draw. Those with a place who weren't in the last draw are told, and those who lost one
/// (<see cref="DrawnPlaces"/>).
/// </summary>
/// <remarks>
/// As for replies, only while the week is open, until it starts: a week not open yet is a 409 <c>session-not-open</c>,
/// a cancelled one <c>session-off</c>, one started <c>session-started</c>, and an ended Social <c>social-ended</c>. With
/// nobody placed yet (fewer than a court's worth In, or no court picked), a 409 <c>too-few-to-draw</c>.
/// </remarks>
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
