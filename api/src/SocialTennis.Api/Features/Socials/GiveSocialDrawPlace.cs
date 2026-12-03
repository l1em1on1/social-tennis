using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager gives someone waiting a place in a week's draw (#16), for every round. Whoever held it waits instead:
/// the two swap places on the list too, so the list shows who's playing, and the draw made again keeps it, as one of
/// the manager's moves on the list.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Every round, not one:</b> nobody sits out a round (ADR-0038), so someone waiting plays all of a place's
/// games or none. To change one round, the manager swaps two places in it.</item>
/// <item><b>Until the week ends, on the night too,</b> as swaps are: once a week has started its list is the draw's to
/// change (ADR-0038, PR 3's notes). A cancelled week is a 409 <c>session-off</c>, one played <c>session-ended</c>, an
/// ended Social <c>social-ended</c>, and a week with no draw <c>no-draw</c>.</item>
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
            return TypedResults.Problem(
                statusCode: StatusCodes.Status409Conflict,
                type: "not-waiting",
                title: "Only someone waiting can take a place in the draw.");
        }

        // They swap places on the list; the draw follows it, so the one waiting takes this place in every round.
        if (holderId is { } id)
        {
            var holder = await db.SocialReplies.SingleAsync(r => r.Id == id, cancellationToken);
            (holder.Position, waiting.Position) = (waiting.Position, holder.Position);
        }

        schedule.KeepOpen(db, now);
        await db.SaveChangesAsync(cancellationToken);
        await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
