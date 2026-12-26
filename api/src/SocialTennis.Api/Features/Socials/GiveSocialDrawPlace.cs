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
/// For every round, since nobody sits one out: to change one round, the manager swaps two places in it.
/// </summary>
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
            // The draw follows the list, so the one waiting takes this place in every round.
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
