using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager cancels one week of a Social, until it starts. It counts as ended from then, so if it was the
/// open week, the week after it opens now. Once saved, those on its
/// list are told (<see cref="SocialWeekCancelled"/>). Cancelling it again changes nothing, and tells nobody.
/// </summary>
public static class CancelSocialSession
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
        if (week.Status == SocialSessionStatus.Cancelled)
        {
            return TypedResults.NoContent();
        }

        schedule.KeepOpen(db, now);
        var row = await SocialSchedule.RowAsync(db, socialId, date, cancellationToken);
        row.CancelledAt = now;
        await WeekCancellation.SaveAsync(db, transaction, notifier, user, schedule.Social, date, backOn: false, cancellationToken);
        return TypedResults.NoContent();
    }
}
