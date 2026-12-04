using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager takes anyone off a week's list (#15): a Player, In or Maybe, or a guest. The rest keep their order, so
/// the next one waiting moves up. A Player taken off has no reply, and may reply again, at the end, while the week takes
/// replies; on the night only a manager puts them back. While the week is open, and on the night too, until it ends
/// (<see cref="SocialSchedule.ListClosed"/>). One not there changes nothing.
/// </summary>
public static class RemoveFromSocialList
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        Guid entryId,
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

        if (schedule.ListClosed(week) is { } closed)
        {
            return closed;
        }

        schedule.KeepOpen(db, now);
        if (await db.SocialReplies.SingleOrDefaultAsync(r => r.Id == entryId && r.SocialId == socialId && r.Date == date, cancellationToken)
            is { } entry)
        {
            db.SocialReplies.Remove(entry);
        }

        await db.SaveChangesAsync(cancellationToken);
        // A draw made already follows the list: someone leaving hands their place to the next one waiting (#16).
        await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
