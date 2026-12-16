using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager brings back a cancelled week of a Social, until it starts. A week after it that opened meanwhile
/// stays open. One not cancelled changes nothing.
/// </summary>
public static class UncancelSocialSession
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
        var (found, refusal) = await WeekToStart.LoadAsync(db, socialId, date, now, cancellationToken);
        if (refusal is not null)
        {
            return refusal;
        }

        if (found is null)
        {
            return TypedResults.NotFound();
        }

        var (schedule, week) = found;

        if (week.Status != SocialSessionStatus.Cancelled)
        {
            return TypedResults.NoContent();
        }

        // Before it's back: the weeks after it that opened while it was cancelled stay open.
        schedule.KeepOpen(db, now);
        var row = await SocialSchedule.RowAsync(db, socialId, date, cancellationToken);
        row.CancelledAt = null;
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
