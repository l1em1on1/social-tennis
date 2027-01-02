using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Accounts;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Jobs;

/// <summary>
/// ADR-0024. Someone who has never signed in stays: a Manager can add a member and record their scores, so a regular
/// player may never sign in. Guests' names, coaching weeks, Challenges and Notifications are here since it's the same daily schedule. Running it
/// twice, or late, does the same.
/// </summary>
public sealed class PurgeInactiveAccountsJob(
    TennisDbContext db, IOptions<AuthOptions> auth, Notifier notifier, TimeProvider clock, ILogger<PurgeInactiveAccountsJob> logger) : IJob
{
    public const int Months = 24;

    public string Name => "purge-inactive-accounts";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var before = clock.GetUtcNow().AddMonths(-Months);

        var due = await db.Users
            .Where(u => u.LastSignedInAt != null && u.LastSignedInAt < before)
            .OrderBy(u => u.Id)
            .Select(u => u.Id)
            .ToListAsync(cancellationToken);

        var items = new JobItems(db, logger);
        var (deleted, kept) = (0, 0);
        foreach (var userId in due)
        {
            await items.RunAsync(
                "Account",
                userId,
                async () =>
                {
                    var outcome = await AccountDeletion.DeleteAsync(
                        db, auth.Value, notifier, userId, null, clock.GetUtcNow(), lastSignedInBefore: before, cancellationToken);
                    if (outcome == AccountDeletion.Outcome.Deleted)
                    {
                        deleted++;
                    }
                    else
                    {
                        kept++;
                        logger.LogInformation("Kept an account with no sign-in since before {Before}: {Outcome}.", before, outcome);
                    }
                },
                cancellationToken);
        }

        logger.LogInformation(
            "Deleted {Deleted} accounts with no sign-in since before {Before}; kept {Kept}.", deleted, before, kept);

        // A guest's name is kept with their week for 24 months: by its date, so a day either side of the Club's zone
        // makes no difference worth a lookup.
        var weeksBefore = DateOnly.FromDateTime(clock.GetUtcNow().AddMonths(-SocialReply.GuestNameMonths).UtcDateTime);
        var forgotten = await db.SocialReplies
            .Where(r => r.GuestName != null && r.Date < weeksBefore)
            .ExecuteUpdateAsync(set => set.SetProperty(r => r.GuestName, (string?)null), cancellationToken);
        // And where a round with a score kept who played it.
        forgotten += await db.SocialRoundPlaces
            .Where(k => k.GuestName != null && k.Date < weeksBefore)
            .ExecuteUpdateAsync(set => set.SetProperty(k => k.GuestName, (string?)null), cancellationToken);
        logger.LogInformation("Forgot the names of {Forgotten} guests on Social weeks before {Before}.", forgotten, weeksBefore);

        var coachedBefore = clock.GetUtcNow().AddDays(-CoachingWeek.DaysKept);
        var coachedBeforeDay = DateOnly.FromDateTime(coachedBefore.UtcDateTime);
        var coached = await db.CoachingWeeks.Where(w => w.Date < coachedBeforeDay).ExecuteDeleteAsync(cancellationToken);
        await db.CoachingSessions.Where(s => s.RemovedAt < coachedBefore).ExecuteDeleteAsync(cancellationToken);
        logger.LogInformation("Deleted {Coached} coaching weeks before {Before}.", coached, coachedBeforeDay);

        // By its date where it never ended and has no score. One the sides never agreed on goes too; an approved one stays.
        var challengedBefore = clock.GetUtcNow().AddDays(-Challenge.DaysKept);
        var challengedBeforeDay = DateOnly.FromDateTime(challengedBefore.UtcDateTime);
        var over = db.Challenges
            .Where(c => c.Ending != null ? c.EndedAt < challengedBefore
                : c.Score == null ? c.Date < challengedBeforeDay
                : c.Score.ConfirmedAt == null && c.Score.AnswerBy == null && c.Score.EnteredAt < challengedBefore);
        var challenged = 0;
        foreach (var id in await over.Select(c => c.Id).ToListAsync(cancellationToken))
        {
            await items.RunAsync(
                "Challenge",
                id,
                async () =>
                {
                    await using var transaction = await ChallengeLock.BeginAsync(db, id, cancellationToken);
                    // Read again: its score may have been agreed while this waited for the lock.
                    challenged += await over.Where(c => c.Id == id).ExecuteDeleteAsync(cancellationToken);
                    await transaction.CommitAsync(cancellationToken);
                },
                cancellationToken);
        }

        logger.LogInformation("Deleted {Challenged} Challenges over before {Before}.", challenged, challengedBefore);

        var sentBefore = clock.GetUtcNow().AddDays(-UserNotification.DaysKept);
        var expired = await db.UserNotifications.Where(n => n.SentAt < sentBefore).ExecuteDeleteAsync(cancellationToken);
        logger.LogInformation("Deleted {Expired} notifications sent before {Before}.", expired, sentBefore);
        items.ThrowIfAnyFailed();
    }
}
