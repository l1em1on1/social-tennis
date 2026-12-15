using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager ends a Social: its weeks run until then. The weeks that had started stay, with what they had;
/// those still to start, the open one too, are gone, with their replies and guests: their rows are deleted, not
/// just out of sight. Nothing about it changes after. Ending it again changes nothing.
/// </summary>
public static class EndSocial
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid socialId,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialSchedule.LockAsync(db, socialId, cancellationToken);
        var schedule = await SocialSchedule.LoadAsync(db, socialId, WeekRows.All, cancellationToken);
        if (schedule is null)
        {
            return TypedResults.NotFound();
        }

        if (schedule.Social.EndedAt is null)
        {
            var now = clock.GetUtcNow();
            schedule.Social.EndedAt = now;
            // Its weeks now are those that had started; any other week's row goes, and its names with it (cascade). Once
            // in a Social's life, so it reads every row to name the weeks kept.
            var kept = schedule.Weeks.All(now).Select(w => w.Date).ToList();
            await db.SocialSessions.Where(r => r.SocialId == socialId && !kept.Contains(r.Date)).ExecuteDeleteAsync(cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        return TypedResults.NoContent();
    }
}
