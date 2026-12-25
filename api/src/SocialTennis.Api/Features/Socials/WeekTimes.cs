using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// When a Social's weeks still to start were on before a change, to tell those on the list of any it moves
/// (<see cref="SocialWeekMoved"/>). Taken before a change to a week's times or the Social's usual ones, which commits through it.
/// It takes back a week's gap too where the change is to its singles, since that counts by them (<see cref="SocialGap"/>).
/// </summary>
internal sealed class WeekTimes
{
    private readonly TennisDbContext db;
    private readonly SocialSchedule schedule;
    private readonly DateTimeOffset now;
    private readonly Dictionary<DateOnly, (TimeOnly Start, TimeOnly End)> before;
    private readonly Dictionary<DateOnly, SocialSingles> singlesBefore;

    private WeekTimes(TennisDbContext db, SocialSchedule schedule, DateTimeOffset now)
    {
        this.db = db;
        this.schedule = schedule;
        this.now = now;
        before = Read();
        singlesBefore = ReadSingles();
    }

    /// <summary>As they stand, under the Social's lock.</summary>
    public static WeekTimes Before(TennisDbContext db, SocialSchedule schedule, DateTimeOffset now) => new(db, schedule, now);

    /// <summary>
    /// Once the change is saved: takes back what Users were told of each week it moved, since that may say the old time,
    /// commits, and tells those holding a Player on the list of each, waiting and Maybe included.
    /// </summary>
    public async Task CommitAsync(IDbContextTransaction transaction, Notifier notifier, ClaimsPrincipal user, CancellationToken cancellationToken)
    {
        var socialId = schedule.Social.Id;
        await TakeBackGapsAsync(socialId, cancellationToken);
        var moved = Read()
            .Where(week => before.TryGetValue(week.Key, out var was) && was != week.Value)
            .ToDictionary(week => week.Key, week => week.Value);
        if (moved.Count == 0)
        {
            await transaction.CommitAsync(cancellationToken);
            return;
        }

        var listed = await WeekNews.TakeBackAsync(db, socialId, moved.Keys, stillOpen: true, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        foreach (var week in listed.OrderBy(week => week.Key))
        {
            notifier.Raise(
                new SocialWeekMoved(socialId, week.Key, moved[week.Key].Start, moved[week.Key].End),
                NotificationAudience.HoldersOf([.. week], schedule.Social.ClubId, user.UserId()));
        }
    }

    /// <summary>
    /// Takes back that a list no longer fills a court, for each week whose singles changed: how many courts it filled was
    /// counted by the old setting, and may never be reached by the new one. An empty place in a draw is one either way.
    /// </summary>
    private async Task TakeBackGapsAsync(Guid socialId, CancellationToken cancellationToken)
    {
        var changed = ReadSingles()
            .Where(week => singlesBefore.TryGetValue(week.Key, out var was) && was != week.Value)
            .Select(week => week.Key)
            .ToList();
        if (changed.Count > 0)
        {
            await db.UserNotifications
                .Where(n => n.SocialId == socialId && n.CourtsToFill != null && n.WeekDate != null && changed.Contains(n.WeekDate.Value))
                .ExecuteDeleteAsync(cancellationToken);
        }
    }

    /// <summary>Each week still to start, one that's off included: its gap would show again once it's back on.</summary>
    private Dictionary<DateOnly, SocialSingles> ReadSingles() =>
        schedule.Weeks.ToStart(now).ToDictionary(w => w.Date, w => w.Settings.Singles);

    /// <summary>The weeks still to start that aren't off, by date: one that's off tells its times if it's brought back.</summary>
    private Dictionary<DateOnly, (TimeOnly Start, TimeOnly End)> Read() =>
        schedule.Weeks.ToStart(now)
            .Where(w => w.Status != SocialSessionStatus.Cancelled)
            .ToDictionary(w => w.Date, w => (w.Settings.StartTime, w.Settings.EndTime));
}
