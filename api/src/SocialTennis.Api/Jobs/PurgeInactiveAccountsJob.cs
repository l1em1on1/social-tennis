using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Accounts;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Jobs;

/// <summary>
/// The daily 24-month retention job (ADR-0024). It deletes the accounts nobody has signed in to for 24 months,
/// through the same path as an Admin's delete (<see cref="AccountDeletion"/>): their Players become Former players,
/// and every result stays. And it forgets the names of guests on Social weeks more than 24 months ago: the list
/// then calls each one "Guest". It also deletes Notifications sent more than
/// <see cref="UserNotification.DaysKept"/> days ago.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Someone who has never signed in stays</b>: a Manager can add a member
/// and record their scores, so a regular player may never sign in.</item>
/// <item><b>An Admin is never deleted by it</b> when that would leave nobody able to act: the deletion
/// path refuses, as it does for an Admin.</item>
/// <item><b>Guests' names and Notifications are here, not in jobs of their own:</b> the same daily schedule, with no
/// other cron entry to deploy.</item>
/// </list>
/// Idempotent: a deleted account is gone, and one kept is kept again; a name forgotten stays forgotten. The time
/// comes from the injected clock (ADR-0016). Someone who signs in while it runs stays: the deletion checks the
/// last sign-in again under the email's sign-in lock. An account whose deletion throws doesn't stop the others, or
/// the guests' names (<see cref="JobItems"/>).
/// </remarks>
public sealed class PurgeInactiveAccountsJob(
    TennisDbContext db, IOptions<AuthOptions> auth, Notifier notifier, TimeProvider clock, ILogger<PurgeInactiveAccountsJob> logger) : IJob
{
    /// <summary>How long an account may go without a sign-in (ADR-0024).</summary>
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

        var sentBefore = clock.GetUtcNow().AddDays(-UserNotification.DaysKept);
        var expired = await db.UserNotifications.Where(n => n.SentAt < sentBefore).ExecuteDeleteAsync(cancellationToken);
        logger.LogInformation("Deleted {Expired} notifications sent before {Before}.", expired, sentBefore);
        items.ThrowIfAnyFailed();
    }
}
