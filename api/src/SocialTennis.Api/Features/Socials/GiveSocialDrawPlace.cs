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
/// Its manager gives someone waiting a place in a week's draw, for every round. Whoever held it waits instead:
/// the two swap places on the list too. An empty place, which only this fills, moves them up the list instead, to just
/// below those playing. Either way the list shows who's playing, and the draw made again keeps it, as one of the
/// manager's moves on the list. Whoever has the place now is told, and whoever hasn't any more (<see cref="DrawnPlaces"/>).
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Every round, not one:</b> nobody sits out a round, so someone waiting plays all of a place's
/// games or none. To change one round, the manager swaps two places in it.</item>
/// <item><b>Until the week ends, on the night too,</b> as swaps are, and as its managers change the list.
/// A cancelled week is a 409 <c>session-off</c>, one played <c>session-ended</c>, an ended Social
/// <c>social-ended</c>, and a week with no draw <c>no-draw</c>.</item>
/// <item>A place the draw hasn't is a 404. A name that isn't waiting (it has a place, is a Maybe, or isn't on the list)
/// is a 409 <c>not-waiting</c>.</item>
/// </list>
/// </remarks>
public static class GiveSocialDrawPlace
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        int place,
        GiveSocialDrawPlaceRequest request,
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

        if (SocialDrawing.ChangeClosed(schedule, week) is { } closed)
        {
            return closed;
        }

        var holders = await db.SocialDrawPlaces.AsNoTracking()
            .Where(p => p.SocialId == socialId && p.Date == date)
            .ToDictionaryAsync(p => p.Place, p => p.EntryId, cancellationToken);
        if (holders.Count == 0)
        {
            return SocialDrawing.NoDraw();
        }

        if (!holders.TryGetValue(place, out var holderId))
        {
            return TypedResults.NotFound();
        }

        var waiting = await db.SocialReplies.SingleOrDefaultAsync(
            r => r.Id == request.EntryId && r.SocialId == socialId && r.Date == date && r.Answer == SocialAnswer.In,
            cancellationToken);
        if (waiting is null || holders.ContainsValue(waiting.Id))
        {
            return Refusals.Conflict(
                RefusalCode.NotWaiting,
                title: "Only someone waiting can take a place in the draw.");
        }

        var standing = await DrawnPlaces.BeforeAsync(db, schedule, now, cancellationToken);
        schedule.KeepOpen(db, now);
        if (holderId is { } id)
        {
            // They swap places on the list; the draw follows it, so the one waiting takes this place in every round.
            var holder = await db.SocialReplies.SingleAsync(r => r.Id == id, cancellationToken);
            (holder.Position, waiting.Position) = (waiting.Position, holder.Position);
            await db.SaveChangesAsync(cancellationToken);
            await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        }
        else
        {
            var ins = await SocialList.InsAsync(db, socialId, date, cancellationToken);
            ins.Remove(waiting);
            ins.Insert(holders.Values.Count(h => h is not null), waiting);
            SocialList.Order(ins);
            await db.SaveChangesAsync(cancellationToken);
            await db.SocialDrawPlaces
                .Where(p => p.SocialId == socialId && p.Date == date && p.Place == place)
                .ExecuteUpdateAsync(set => set.SetProperty(p => p.EntryId, (Guid?)waiting.Id), cancellationToken);
        }

        await standing.CommitAsync(transaction, notifier, user, cancellationToken);
        return TypedResults.NoContent();
    }
}
