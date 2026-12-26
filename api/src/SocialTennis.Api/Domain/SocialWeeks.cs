namespace SocialTennis.Api.Domain;

/// <summary>Courts are a value, so two settings compare by them.</summary>
public sealed record WeekSettings(
    TimeOnly StartTime,
    TimeOnly EndTime,
    CourtPicks Courts,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles);

/// <summary>
/// RoundMinutes and KeepScores are the ones the week started with, if the Social has changed since.
/// </summary>
public sealed record SocialWeek(
    DateOnly Date,
    WeekSettings Settings,
    int RoundMinutes,
    bool KeepScores,
    string? Note,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    SocialSessionStatus Status,
    bool Changed,
    bool CalledLately)
{
    /// <summary>Whether or not they're closed. The week's places and draw are cut by how many.</summary>
    public IReadOnlyList<Guid> Courts => Settings.Courts.Ids;
}

/// <summary>
/// Which rows of a Social's weeks a read holds. A Social gains a row or so a week for as long as it runs, and only a
/// change to its settings (<see cref="SocialWeeks.Freeze"/>) and its ending read them all: every other read holds those
/// from two weeks back, and those of the dates it names.
/// </summary>
public sealed record WeekRows(DateOnly From, IReadOnlyList<DateOnly> Dates)
{
    /// <summary>Past any time zone's yesterday, with a week to spare.</summary>
    private const int DaysBack = 14;

    /// <summary>Every row there is.</summary>
    public static readonly WeekRows All = new(DateOnly.MinValue, []);

    /// <summary>
    /// Every week before <see cref="From"/> is over wherever the Club is, so the weeks from there on stand as they
    /// would with every row.
    /// </summary>
    public static WeekRows Around(DateTimeOffset now, params IReadOnlyList<DateOnly> dates) =>
        new(DateOnly.FromDateTime(now.UtcDateTime).AddDays(-DaysBack), dates);

    public bool Whole => From == DateOnly.MinValue;

    public bool Holds(DateOnly date) => date >= From || Dates.Contains(date);

    public IQueryable<SocialSession> Of(IQueryable<SocialSession> rows)
    {
        var (from, dates) = (From, Dates);
        return Whole ? rows
            : dates.Count == 0 ? rows.Where(r => r.Date >= from)
            : rows.Where(r => r.Date >= from || dates.Contains(r.Date));
    }
}

/// <summary>
/// Worked out on read, from the Social's settings, the rows of the weeks with something of their own, and the clock
/// (ADR-0016). Nothing runs in the background: a week opens because the clock says the week before it has ended. A
/// cancelled week counts as ended.
/// Throws when asked about a week whose row it doesn't hold (<see cref="WeekRows"/>), since a week read without its row
/// would look as if it had nothing of its own.
/// </summary>
public sealed class SocialWeeks
{
    private readonly Social social;
    private readonly Dictionary<DateOnly, SocialSession> rows;
    private readonly TimeZoneInfo zone;
    private readonly IReadOnlyDictionary<Guid, Court> courts;
    private readonly WeekRows held;

    /// <summary>Rows are those Held names.</summary>
    public SocialWeeks(
        Social social, IEnumerable<SocialSession> rows, string timeZone, IReadOnlyDictionary<Guid, Court> courts, WeekRows held)
    {
        this.social = social;
        this.rows = rows.ToDictionary(r => r.Date);
        zone = TimeZoneInfo.FindSystemTimeZoneById(timeZone);
        this.courts = courts;
        this.held = held;
    }

    /// <summary>For a read that holds every row.</summary>
    public IReadOnlyList<SocialWeek> All(DateTimeOffset now) =>
        held.Whole ? Recent(now) : throw NotHeld("every week");

    /// <summary>
    /// Soonest first, with those past the range up to the furthest with a row of its own: one saved when the weeks ran
    /// a year ahead isn't a week yet, but will be, so a change to every week to come must reach it too.
    /// </summary>
    public IReadOnlyList<SocialWeek> ToStart(DateTimeOffset now) =>
        [.. Through(rows.Keys.Append(LastIn(now)).Max(), now).Where(w => w.StartsAt > now)];

    private DateOnly LastIn(DateTimeOffset now) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(now, zone).DateTime).AddDays(7 * Social.WeeksAhead);

    /// <summary>From the first whose rows are all held: every week still to end is among them.</summary>
    private List<SocialWeek> Recent(DateTimeOffset now) => Through(LastIn(now), now);

    private DateOnly FirstHeld =>
        held.From <= social.FirstDate ? social.FirstDate : held.From.AddDays(DaysToWeekday(held.From));

    /// <summary>0 if it's on it.</summary>
    private int DaysToWeekday(DateOnly date) => (7 - ((date.DayNumber - social.FirstDate.DayNumber) % 7)) % 7;

    private List<SocialWeek> Through(DateOnly last, DateTimeOffset now)
    {
        var weeks = new List<SocialWeek>();
        // When the last week played before this one ends: none before the first, so it's open from the start. None
        // before the first held either, which gives the same: a week played before that one has ended (WeekRows.Around).
        DateTimeOffset? before = null;
        for (var date = FirstHeld; date <= last; date = date.AddDays(7))
        {
            if (WeekOn(date, before, now) is not { } week)
            {
                break;
            }

            weeks.Add(week);
            if (week.Status != SocialSessionStatus.Cancelled)
            {
                before = week.EndsAt;
            }
        }

        return weeks;
    }

    /// <summary>
    /// Null if the Social had ended before it started. Before is when the last week played before it ends, to tell
    /// whether it's open.
    /// </summary>
    private SocialWeek? WeekOn(DateOnly date, DateTimeOffset? before, DateTimeOffset now)
    {
        if (!held.Holds(date))
        {
            throw NotHeld($"the week of {date:O}");
        }

        rows.TryGetValue(date, out var row);
        var settings = SettingsOf(row);
        var startsAt = ClubCalendar.Instant(date, settings.StartTime, zone);
        if (startsAt >= social.EndedAt)
        {
            return null;
        }

        var endsAt = ClubCalendar.Instant(date, settings.EndTime, zone);
        var status = row?.CancelledAt is not null ? SocialSessionStatus.Cancelled
            : now >= endsAt ? SocialSessionStatus.Ended
            : now >= startsAt ? SocialSessionStatus.Started
            : row?.OpenedAt is not null || before is null || now >= before ? SocialSessionStatus.Open
            : SocialSessionStatus.Upcoming;
        var round = row?.RoundMinutes ?? social.RoundMinutes;
        var scores = row?.KeepScores ?? social.KeepScores;
        var changed = settings != Own || round != social.RoundMinutes || scores != social.KeepScores;
        var calledLately = row?.CalledAt is { } called && now < called.AddHours(SocialSession.HoursBetweenCalls);
        return new SocialWeek(date, settings, round, scores, row?.Note, startsAt, endsAt, status, changed, calledLately);
    }

    private InvalidOperationException NotHeld(string what) =>
        new($"This read of Social {social.Id} doesn't hold the rows for {what}.");

    /// <summary>Null if it isn't one of its weeks.</summary>
    public SocialWeek? Week(DateOnly date, DateTimeOffset now)
    {
        if (date >= FirstHeld)
        {
            return Recent(now).SingleOrDefault(w => w.Date == date);
        }

        // One from before the rows held from: over long since, so it stands by its own row alone.
        return date >= social.FirstDate && DaysToWeekday(date) == 0 ? WeekOn(date, before: null, now) : null;
    }

    /// <summary>The one being played, and those to come, cancelled or not.</summary>
    public IReadOnlyList<SocialWeek> Upcoming(DateTimeOffset now) => [.. Recent(now).Where(w => w.EndsAt > now)];

    /// <summary>
    /// For <see cref="WeekRows.Around"/>: the page's weeks, one more in case the latest isn't over, and that one.
    /// </summary>
    public static IReadOnlyList<DateOnly> PastDates(Social social, string timeZone, DateTimeOffset now, int offset, int limit) =>
        LastToStart(social, TimeZoneInfo.FindSystemTimeZoneById(timeZone), now) is { } last
            ? [.. Back(social, last, offset, limit + 1).Prepend(last).Distinct()]
            : [];

    /// <summary>
    /// Latest first. The weeks are counted by date, not read: every week before the latest to start is over.
    /// </summary>
    public (IReadOnlyList<SocialWeek> Weeks, int Total) Past(DateTimeOffset now, int offset, int limit)
    {
        if (LastToStart(social, zone, now) is not { } last)
        {
            return ([], 0);
        }

        var latest = WeekOn(last, before: null, now) is { } week && week.EndsAt <= now ? last : last.AddDays(-7);
        return ([.. Back(social, latest, offset, limit).Select(date => WeekOn(date, before: null, now)!)], WeeksThrough(social, latest));
    }

    /// <summary>On or before today where the Club is, or the day it ended. Null before its first.</summary>
    private static DateOnly? LastToStart(Social social, TimeZoneInfo zone, DateTimeOffset now)
    {
        var until = social.EndedAt is { } ended && ended < now ? ended : now;
        var day = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(until, zone).DateTime);
        return day < social.FirstDate ? null : day.AddDays(-((day.DayNumber - social.FirstDate.DayNumber) % 7));
    }

    private static int WeeksThrough(Social social, DateOnly latest) =>
        latest < social.FirstDate ? 0 : ((latest.DayNumber - social.FirstDate.DayNumber) / 7) + 1;

    private static IEnumerable<DateOnly> Back(Social social, DateOnly latest, int skip, int count)
    {
        var weeks = WeeksThrough(social, latest);
        for (var week = skip; week < weeks && count > 0; week++, count--)
        {
            yield return latest.AddDays(-7 * week);
        }
    }

    /// <summary>To come, or being played. Null once it has ended, or while every week in range is cancelled.</summary>
    public SocialWeek? Next(DateTimeOffset now) =>
        Recent(now).FirstOrDefault(w => w.EndsAt > now && w.Status != SocialSessionStatus.Cancelled);

    /// <summary>
    /// Call it before anything about the Social or its weeks changes, so the change can't close a week open by the
    /// clock alone. Returns the rows this adds: those it changes are already tracked.
    /// </summary>
    public IReadOnlyList<SocialSession> KeepOpen(DateTimeOffset now)
    {
        var added = new List<SocialSession>();
        foreach (var week in Recent(now).Where(w => w.Status == SocialSessionStatus.Open))
        {
            var row = RowFor(week.Date, added);
            row.OpenedAt ??= now;
        }

        return added;
    }

    public DateTimeOffset At(DateOnly date, TimeOnly time) => ClubCalendar.Instant(date, time, zone);

    /// <summary>
    /// Call it before the Social's settings change, with its new start, on a read that holds every row, so the change
    /// reaches only the weeks still to start. A week the new start would put in the past keeps its settings too, so no
    /// change starts a week. Returns the rows this adds: those it changes are already tracked.
    /// </summary>
    public IReadOnlyList<SocialSession> Freeze(DateTimeOffset now, TimeOnly startTime)
    {
        var added = new List<SocialSession>();
        var kept = All(now).Where(w => w.StartsAt <= now
            || (rows.GetValueOrDefault(w.Date)?.StartTime is null && At(w.Date, startTime) <= now));
        foreach (var week in kept.ToList())
        {
            var row = RowFor(week.Date, added);
            var settings = week.Settings;
            row.StartTime = settings.StartTime;
            row.EndTime = settings.EndTime;
            row.CourtIds = [.. settings.Courts.Ids];
            row.Format = settings.Format;
            row.RiverStart = settings.RiverStart;
            row.Singles = settings.Singles;
            // Only one that has started keeps its round and scores: today's, kept only from a start in the past, follows.
            if (week.StartsAt <= now)
            {
                row.RoundMinutes = week.RoundMinutes;
                row.KeepScores = week.KeepScores;
            }
        }

        return added;
    }

    /// <summary>
    /// Only what differs from the Social's is kept, so what it's set back to follows the Social again. The times go as
    /// a pair, and so do the format and its river start.
    /// </summary>
    public static void SetOwn(SocialSession row, Social social, WeekSettings wanted)
    {
        var river = wanted.Format == SocialFormat.UpAndDownTheRiver ? wanted.RiverStart : null;
        var ownTimes = (wanted.StartTime, wanted.EndTime) != (social.StartTime, social.EndTime);
        row.StartTime = ownTimes ? wanted.StartTime : null;
        row.EndTime = ownTimes ? wanted.EndTime : null;
        row.CourtIds = wanted.Courts != CourtPicks.Of(social.CourtIds) ? [.. wanted.Courts.Ids] : null;
        var ownDraw = (wanted.Format, river) != (social.Format, social.RiverStart);
        row.Format = ownDraw ? wanted.Format : null;
        row.RiverStart = ownDraw ? river : null;
        row.Singles = wanted.Singles != social.Singles ? wanted.Singles : null;
    }

    private WeekSettings Own =>
        new(social.StartTime, social.EndTime, Known(social.CourtIds), social.Format, social.RiverStart, social.Singles);

    /// <summary>An id that isn't one of the Club's courts is left out.</summary>
    private CourtPicks Known(IEnumerable<Guid> ids) => CourtPicks.Of(ids.Where(courts.ContainsKey));

    private WeekSettings SettingsOf(SocialSession? row)
    {
        var (start, end) = row is { StartTime: { } ownStart, EndTime: { } ownEnd }
            ? (ownStart, ownEnd)
            : (social.StartTime, social.EndTime);
        var (format, river) = row?.Format is { } ownFormat
            ? (ownFormat, ownFormat == SocialFormat.UpAndDownTheRiver ? row.RiverStart : null)
            : (social.Format, social.RiverStart);
        return new WeekSettings(
            start,
            end,
            Known(row?.CourtIds ?? social.CourtIds),
            format,
            river,
            row?.Singles ?? social.Singles);
    }

    private SocialSession RowFor(DateOnly date, List<SocialSession> added)
    {
        if (!rows.TryGetValue(date, out var row))
        {
            row = new SocialSession { SocialId = social.Id, Date = date };
            rows[date] = row;
            added.Add(row);
        }

        return row;
    }
}
