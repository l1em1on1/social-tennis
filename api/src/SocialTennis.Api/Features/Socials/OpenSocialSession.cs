using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>One open already tells nobody: the morning's job does (<see cref="Jobs.TellOpenWeeksJob"/>).</summary>
public static class OpenSocialSession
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
            return SocialSchedule.Cancelled();
        }

        schedule.KeepOpen(db, now);
        var row = await SocialSchedule.RowAsync(db, socialId, date, cancellationToken);
        row.OpenedAt ??= now;
        WeekOpeningNews? news = null;
        if (week.Status == SocialSessionStatus.Upcoming)
        {
            row.OpeningToldAt = now;
            news = await WeekOpening.NewsAsync(db, schedule.Social, date, now, cancellationToken);
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        if (news is not null)
        {
            WeekOpening.Raise(notifier, schedule.Social, news, user.UserId());
        }

        return TypedResults.NoContent();
    }
}
