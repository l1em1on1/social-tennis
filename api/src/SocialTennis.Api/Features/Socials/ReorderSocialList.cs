using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager puts a week's list in the order they want: moved up and down on the screen, and sent whole, as
/// the League start sends its ladder. The places follow the new order; one empty in the draw stays empty. Once there's a
/// draw, a move that gives a place in it tells whoever has it now, and whoever hasn't any more (<see cref="DrawnPlaces"/>).
/// While the week is open, and on the night too, until it ends.
/// </summary>
/// <remarks>
/// The order must name every In on the list, each once, and nothing else: if someone replied or left since the
/// screen loaded, it's a 409 <c>list-changed</c> and nothing moves. The Ins take the positions they held between
/// them, in the new order, so the Maybes keep theirs and a new reply still goes to the end.
/// </remarks>
public static class ReorderSocialList
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        ReorderSocialListRequest request,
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

        if (schedule.ListClosed(week) is { } closed)
        {
            return closed;
        }

        var ins = (await SocialList.InsAsync(db, socialId, date, cancellationToken)).ToDictionary(r => r.Id);
        if (ins.Count != request.Order.Count || !request.Order.All(ins.ContainsKey))
        {
            return Refusals.Conflict(
                RefusalCode.ListChanged,
                title: "The list changed while you were sorting it. Have a look and try again.");
        }

        var places = await DrawnPlaces.BeforeAsync(db, schedule, now, cancellationToken);
        schedule.KeepOpen(db, now);
        SocialList.Order([.. request.Order.Select(id => ins[id])]);
        await db.SaveChangesAsync(cancellationToken);
        await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        await places.CommitAsync(transaction, notifier, user, cancellationToken);
        return TypedResults.NoContent();
    }
}
