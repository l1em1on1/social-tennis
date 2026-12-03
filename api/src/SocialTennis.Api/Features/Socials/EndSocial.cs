using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager ends a Social (#15): its weeks run until then. The weeks that had started stay, with what they had;
/// those still to start, the open one too, are gone. Nothing about it changes after. Ending it again changes nothing.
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
        var schedule = await SocialSchedule.LoadAsync(db, socialId, cancellationToken);
        if (schedule is null)
        {
            return TypedResults.NotFound();
        }

        if (schedule.Social.EndedAt is null)
        {
            schedule.Social.EndedAt = clock.GetUtcNow();
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        return TypedResults.NoContent();
    }
}
