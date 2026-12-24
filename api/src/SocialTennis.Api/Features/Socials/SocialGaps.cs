using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// How full a Social's weeks were before someone left, for the gaps that leaves (<see cref="SocialGap"/>): before the draw,
/// a court the list filled and no longer does; after it, a place in the draw that's now empty. Whatever takes a name off a
/// week takes one of these first, and raises what it made once that's committed.
/// </summary>
/// <remarks>
/// Nothing has to say a gap is filled: <see cref="NotificationInbox"/> leaves out one that is, and
/// <see cref="SocialGapComposer"/> says nothing of it.
/// </remarks>
internal sealed class SocialGaps
{
    /// <summary>One week, as it stands.</summary>
    /// <param name="Courts">How many courts the list fills.</param>
    /// <param name="Placed">How many Ins that takes.</param>
    /// <param name="Empty">The empty places in its draw; none without one. None count once every round has a score.</param>
    private sealed record Fill(int Ins, int Courts, int Placed, int? Empty);

    private readonly TennisDbContext db;
    private readonly SocialSchedule schedule;
    private readonly DateTimeOffset now;
    private readonly Dictionary<DateOnly, Fill> before;

    private SocialGaps(TennisDbContext db, SocialSchedule schedule, DateTimeOffset now, Dictionary<DateOnly, Fill> before)
    {
        this.db = db;
        this.schedule = schedule;
        this.now = now;
        this.before = before;
    }

    /// <summary>As they stand, under the Social's lock.</summary>
    public static async Task<SocialGaps> BeforeAsync(
        TennisDbContext db, SocialSchedule schedule, DateTimeOffset now, CancellationToken cancellationToken) =>
        new(db, schedule, now, await ReadAsync(db, schedule, now, cancellationToken));

    /// <summary>Once the change is saved: the gap it left on each week, to raise after the commit.</summary>
    public async Task<IReadOnlyList<SocialGap>> MadeAsync(CancellationToken cancellationToken)
    {
        var after = await ReadAsync(db, schedule, now, cancellationToken);
        return
        [
            .. from week in after
               let had = before.GetValueOrDefault(week.Key)
               where had is not null && week.Value.Ins < had.Ins
                   && (week.Value.Empty is { } empty ? empty > (had.Empty ?? 0) : week.Value.Courts < had.Courts)
               select new SocialGap(schedule.Social.Id, week.Key, week.Value.Empty is null ? had.Placed : null),
        ];
    }

    /// <summary>For those who run the Social, but the User who made the change.</summary>
    /// <param name="raisedBy">That User; none for a job.</param>
    public static void Raise(Notifier notifier, IEnumerable<SocialGap> gaps, Guid clubId, Guid? raisedBy)
    {
        foreach (var gap in gaps)
        {
            notifier.Raise(gap, NotificationAudience.RunnersOf(gap.SocialId, clubId, raisedBy));
        }
    }

    private static async Task<Dictionary<DateOnly, Fill>> ReadAsync(
        TennisDbContext db, SocialSchedule schedule, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var socialId = schedule.Social.Id;
        var weeks = schedule.Weeks.Upcoming(now).Where(w => w.Status is SocialSessionStatus.Open or SocialSessionStatus.Started).ToList();
        List<DateOnly> dates = [.. weeks.Select(w => w.Date)];
        var ins = (await db.SocialReplies
                .Where(r => r.SocialId == socialId && dates.Contains(r.Date) && r.Answer == SocialAnswer.In)
                .Select(r => new { r.Date, r.HappyToPlaySingles })
                .ToListAsync(cancellationToken))
            .ToLookup(r => r.Date, r => r.HappyToPlaySingles);
        var empty = await db.SocialDraws
            .Where(d => d.SocialId == socialId && dates.Contains(d.Date))
            .Select(d => new
            {
                d.Date,
                Empty = d.Rounds > db.SocialRoundPlaces.Where(k => k.SocialId == socialId && k.Date == d.Date).Select(k => k.Round).Distinct().Count()
                    ? db.SocialDrawPlaces.Count(p => p.SocialId == socialId && p.Date == d.Date && p.EntryId == null)
                    : 0,
            })
            .ToDictionaryAsync(d => d.Date, d => d.Empty, cancellationToken);
        return weeks.ToDictionary(
            w => w.Date,
            w =>
            {
                List<bool> ticks = [.. ins[w.Date]];
                var places = SocialPlaces.Of(w.Settings.Singles, w.Courts.Count, ticks);
                return new Fill(
                    ticks.Count,
                    places.DoublesCourts + places.SinglesCourts,
                    places.Playing,
                    empty.TryGetValue(w.Date, out var left) ? left : null);
            });
    }
}
