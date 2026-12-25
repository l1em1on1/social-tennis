using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager opens a week of a Social for replies early: any week to come, not cancelled, until it starts.
/// It stays open, whatever happens to the weeks before it, and the members it's for are told at once. One open already
/// changes nothing, and tells nobody: the morning's job does (<see cref="Jobs.TellOpenWeeksJob"/>).
/// </summary>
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
        IReadOnlyList<Guid> toTell = [];
        if (week.Status == SocialSessionStatus.Upcoming)
        {
            row.OpeningToldAt = now;
            toTell = await WeekOpening.PlayersToTellAsync(db, schedule.Social, date, cancellationToken);
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        WeekOpening.Raise(notifier, schedule.Social, date, toTell, user.UserId());
        return TypedResults.NoContent();
    }
}
