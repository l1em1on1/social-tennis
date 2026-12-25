using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Jobs;

/// <summary>
/// The morning after a week of a Social opens for replies, tells the members it's for (<see cref="SocialWeekOpened"/>).
/// A week opens as the one before it ends, late in the evening and with nothing running to notice (<see cref="SocialWeeks"/>),
/// so this looks each morning for the weeks open now that nobody has been told of. One its manager opens early is told of
/// at once (<see cref="OpenSocialSession"/>).
/// </summary>
/// <remarks>
/// Idempotent: each week is marked told, and committed, before the news is raised, so a second run, or a crash, tells
/// nobody twice. A Social that throws doesn't stop the others (<see cref="JobItems"/>).
/// </remarks>
public sealed class TellOpenWeeksJob(TennisDbContext db, Notifier notifier, TimeProvider clock, ILogger<TellOpenWeeksJob> logger) : IJob
{
    public string Name => "tell-open-weeks";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var socialIds = await db.Socials
            .Where(s => s.EndedAt == null)
            .OrderBy(s => s.Id)
            .Select(s => s.Id)
            .ToListAsync(cancellationToken);
        var items = new JobItems(db, logger);
        var told = 0;
        foreach (var socialId in socialIds)
        {
            await items.RunAsync("Social", socialId, async () => told += await TellAsync(socialId, cancellationToken), cancellationToken);
        }

        logger.LogInformation("Told members of {Told} weeks open for replies.", told);
        items.ThrowIfAnyFailed();
    }

    /// <summary>One Social's weeks open now and not told of yet: how many there were.</summary>
    private async Task<int> TellAsync(Guid socialId, CancellationToken cancellationToken)
    {
        await using var transaction = await SocialLock.BeginAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        if (await SocialSchedule.LoadAsync(db, socialId, WeekRows.Around(now), cancellationToken) is not { Social.EndedAt: null } schedule)
        {
            return 0;
        }

        var news = new List<(DateOnly Date, IReadOnlyList<Guid> PlayerIds)>();
        foreach (var week in schedule.Weeks.Upcoming(now).Where(w => w.Status == SocialSessionStatus.Open))
        {
            var row = await SocialSchedule.RowAsync(db, socialId, week.Date, cancellationToken);
            if (row.OpeningToldAt is not null)
            {
                continue;
            }

            row.OpeningToldAt = now;
            news.Add((week.Date, await WeekOpening.PlayersToTellAsync(db, schedule.Social, week.Date, cancellationToken)));
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        foreach (var (date, playerIds) in news)
        {
            WeekOpening.Raise(notifier, schedule.Social, date, playerIds, openedBy: null);
        }

        return news.Count;
    }
}
