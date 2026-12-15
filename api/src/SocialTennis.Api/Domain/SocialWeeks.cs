namespace SocialTennis.Api.Domain;

/// <summary>A week's settings: the Social's, with whatever that week changed for itself.</summary>
/// <param name="Courts">The courts it picks, the top court first: a value, so two settings compare by them.</param>
public sealed record WeekSettings(
    TimeOnly StartTime,
    TimeOnly EndTime,
    CourtPicks Courts,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles);

/// <summary>One week of a Social, as it stands at a moment.</summary>
/// <param name="RoundMinutes">The Social's round, or the one the week had when it started, if the Social has changed since.</param>
/// <param name="KeepScores">The same, for whether its games take scores.</param>
/// <param name="Changed">Its settings aren't the Social's as they are now.</param>
public sealed record SocialWeek(
    DateOnly Date,
    WeekSettings Settings,
    int RoundMinutes,
    bool KeepScores,
    string? Note,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    SocialSessionStatus Status,
    bool Changed)
{
    /// <summary>
    /// The courts it's played on, the top court first: those it picks, whether or not they're closed (ADR-0045). Its
    /// places and draw are cut by how many.
    /// </summary>
    public IReadOnlyList<Guid> Courts => Settings.Courts.Ids;
}

/// <summary>
/// Which rows of a Social's weeks (<see cref="SocialSession"/>) a read holds. A Social gains a row or so a week for as
/// long as it runs, and only a change to its settings (<see cref="SocialWeeks.Freeze"/>) and its ending read them
/// all: every other read holds those from two weeks back, and those of the dates it asks about by name.
/// </summary>
/// <param name="From">Every row from this date on is held.</param>
/// <param name="Dates">Dates before it whose rows are held too.</param>
public sealed record WeekRows(DateOnly From, IReadOnlyList<DateOnly> Dates)
{
    /// <summary>How far back the rows around now go: past any time zone's yesterday, with a week to spare.</summary>
    private const int DaysBack = 14;

    /// <summary>Every row there is.</summary>
    public static readonly WeekRows All = new(DateOnly.MinValue, []);

    /// <summary>
    /// The rows around <paramref name="now"/>, and those of <paramref name="dates"/>. Every week before
    /// <see cref="From"/> is over wherever the Club is, so the weeks from there on stand as they would with every row:
    /// a week still to start is open once the last week played before it has ended, and one that old has.
    /// </summary>
    public static WeekRows Around(DateTimeOffset now, params IReadOnlyList<DateOnly> dates) =>
        new(DateOnly.FromDateTime(now.UtcDateTime).AddDays(-DaysBack), dates);

    /// <summary>Every row is held.</summary>
    public bool Whole => From == DateOnly.MinValue;

    public bool Holds(DateOnly date) => date >= From || Dates.Contains(date);

    /// <summary>
    /// Whether the rows held from <see cref="From"/> are enough at <paramref name="now"/>: with six days to spare, so
    /// rows read at one instant still serve a moment later, over midnight.
    /// </summary>
    public bool Reaches(DateTimeOffset now) => From <= Around(now).From.AddDays(6);

    /// <summary>Those of <paramref name="rows"/> held.</summary>
    public IQueryable<SocialSession> Of(IQueryable<SocialSession> rows)
    {
        var (from, dates) = (From, Dates);
        return Whole ? rows
            : dates.Count == 0 ? rows.Where(r => r.Date >= from)
            : rows.Where(r => r.Date >= from || dates.Contains(r.Date));
    }
}

/// <summary>
/// The weeks of one Social (ADR-0038), worked out on read from its settings, the rows of the weeks with
/// something of their own (<see cref="SocialSession"/>), the Club's time zone and the clock (ADR-0016). Nothing
/// runs in the background: a week opens because the clock says the week before it has ended.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Its weeks</b> are the dates on its weekday from <see cref="Social.FirstDate"/>, as far as
/// <see cref="Social.WeeksAhead"/> weeks past today. Once it has ended, only those that had started by then. A row
/// further off than that, saved when they ran a year ahead, is kept, and is a week again once in range.</item>
/// <item><b>A week opens for replies when the one before it ends</b>, at that week's end time in the Club's time
/// zone. A cancelled week counts as ended, so the week after it opens when the last one played ends. The first
/// week, with none before it, is open from the start. A manager can open any week early, and a week once open
/// stays open until it starts (<see cref="KeepOpen"/>).</item>
/// <item><b>A week's settings</b> are the Social's, except those it changed for itself.</item>
/// <item><b>A week plays on the courts it picks</b>, closed or not: a closure only tells its managers (ADR-0045). An
/// id that isn't one of the Club's courts is left out here, the one place, so a week's courts, their count and its
/// draw's numbers agree.</item>
/// <item><b>It works from the rows it holds</b> (<see cref="WeekRows"/>), and throws when asked about a week whose
/// row it doesn't hold, since a week read without its row would look as if it had nothing of its own.</item>
/// </list>
/// </remarks>
public sealed class SocialWeeks
{
    private readonly Social social;
    private readonly Dictionary<DateOnly, SocialSession> rows;
    private readonly TimeZoneInfo zone;
    private readonly IReadOnlyDictionary<Guid, Court> courts;
    private readonly WeekRows held;

    /// <param name="rows">Its rows, those <paramref name="held"/> names.</param>
    /// <param name="courts">The Club's courts by id.</param>
    public SocialWeeks(
        Social social, IEnumerable<SocialSession> rows, string timeZone, IReadOnlyDictionary<Guid, Court> courts, WeekRows held)
    {
        this.social = social;
        this.rows = rows.ToDictionary(r => r.Date);
        zone = TimeZoneInfo.FindSystemTimeZoneById(timeZone);
        this.courts = courts;
        this.held = held;
    }

    /// <summary>Every week there is now, first first: for a read that holds every row.</summary>
    public IReadOnlyList<SocialWeek> All(DateTimeOffset now) =>
        held.Whole ? Recent(now) : throw NotHeld("every week");

    /// <summary>
    /// The weeks still to start, soonest first, and those past the range up to the furthest with a row of its own:
    /// one saved when the weeks ran a year ahead isn't a week yet, but will be, so a change to every week to
    /// come must reach it too.
    /// </summary>
    public IReadOnlyList<SocialWeek> ToStart(DateTimeOffset now) =>
        [.. Through(rows.Keys.Append(LastIn(now)).Max(), now).Where(w => w.StartsAt > now)];

    /// <summary>The last date in range: <see cref="Social.WeeksAhead"/> weeks past today, where the Club is.</summary>
    private DateOnly LastIn(DateTimeOffset now) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(now, zone).DateTime).AddDays(7 * Social.WeeksAhead);

    /// <summary>The weeks from the first whose rows are all held, as far as the range goes: every week still to end is among them.</summary>
    private List<SocialWeek> Recent(DateTimeOffset now) => Through(LastIn(now), now);

    /// <summary>The first week from <see cref="WeekRows.From"/> on: the Social's first, or the first on its weekday since.</summary>
    private DateOnly FirstHeld =>
        held.From <= social.FirstDate ? social.FirstDate : held.From.AddDays(DaysToWeekday(held.From));

    /// <summary>How many days from this date to the next on the Social's weekday: none if it's on it.</summary>
    private int DaysToWeekday(DateOnly date) => (7 - ((date.DayNumber - social.FirstDate.DayNumber) % 7)) % 7;

    /// <summary>Its weeks from <see cref="FirstHeld"/> as far as <paramref name="last"/>, as they stand at <paramref name="now"/>.</summary>
    private List<SocialWeek> Through(DateOnly last, DateTimeOffset now)
    {
        if (!held.Reaches(now))
        {
            throw NotHeld("the weeks around now");
        }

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
    /// The week on one of its dates, or none if the Social had ended before it started. A week that has started takes
    /// nothing from the weeks before it.
    /// </summary>
    /// <param name="before">When the last week played before it ends, to tell whether it's open.</param>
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
        return new SocialWeek(date, settings, round, scores, row?.Note, startsAt, endsAt, status, changed);
    }

    private InvalidOperationException NotHeld(string what) =>
        new($"This read of Social {social.Id} doesn't hold the rows for {what}.");

    /// <summary>The week on this date, or none if it isn't one of its weeks.</summary>
    public SocialWeek? Week(DateOnly date, DateTimeOffset now)
    {
        if (date >= FirstHeld)
        {
            return Recent(now).SingleOrDefault(w => w.Date == date);
        }

        // One from before the rows held from: over long since, so it stands by its own row alone.
        return date >= social.FirstDate && DaysToWeekday(date) == 0 ? WeekOn(date, before: null, now) : null;
    }

    /// <summary>The weeks not over yet, soonest first: the one being played, and those to come, cancelled or not.</summary>
    public IReadOnlyList<SocialWeek> Upcoming(DateTimeOffset now) => [.. Recent(now).Where(w => w.EndsAt > now)];

    /// <summary>
    /// The dates whose rows a page of <see cref="Past"/> reads, for <see cref="WeekRows.Around"/>: the page's weeks,
    /// one more in case the latest isn't over, and that one.
    /// </summary>
    public static IReadOnlyList<DateOnly> PastDates(Social social, string timeZone, DateTimeOffset now, int offset, int limit) =>
        LastToStart(social, TimeZoneInfo.FindSystemTimeZoneById(timeZone), now) is { } last
            ? [.. Back(social, last, offset, limit + 1).Prepend(last).Distinct()]
            : [];

    /// <summary>
    /// A page of the weeks over, the latest first, played or cancelled, and how many there are in all. The weeks are
    /// counted by date, not read: every week before the latest to start is over.
    /// </summary>
    public (IReadOnlyList<SocialWeek> Weeks, int Total) Past(DateTimeOffset now, int offset, int limit)
    {
        if (LastToStart(social, zone, now) is not { } last)
        {
            return ([], 0);
        }

        var latest = WeekOn(last, before: null, now) is { } week && week.EndsAt <= now ? last : last.AddDays(-7);
        var total = latest < social.FirstDate ? 0 : ((latest.DayNumber - social.FirstDate.DayNumber) / 7) + 1;
        return ([.. Back(social, latest, offset, limit).Select(date => WeekOn(date, before: null, now)!)], total);
    }

    /// <summary>
    /// The date of the latest week that could have started: on or before today where the Club is, or the day it ended.
    /// None before its first.
    /// </summary>
    private static DateOnly? LastToStart(Social social, TimeZoneInfo zone, DateTimeOffset now)
    {
        var until = social.EndedAt is { } ended && ended < now ? ended : now;
        var day = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(until, zone).DateTime);
        return day < social.FirstDate ? null : day.AddDays(-((day.DayNumber - social.FirstDate.DayNumber) % 7));
    }

    /// <summary>Up to <paramref name="count"/> of its dates going back from <paramref name="latest"/>, after skipping <paramref name="skip"/>.</summary>
    private static IEnumerable<DateOnly> Back(Social social, DateOnly latest, int skip, int count)
    {
        var weeks = latest < social.FirstDate ? 0 : ((latest.DayNumber - social.FirstDate.DayNumber) / 7) + 1;
        for (var week = skip; week < weeks && count > 0; week++, count--)
        {
            yield return latest.AddDays(-7 * week);
        }
    }

    /// <summary>
    /// The next week to be played, or being played: none once it has ended, nor while every week in range is cancelled.
    /// </summary>
    public SocialWeek? Next(DateTimeOffset now) =>
        Recent(now).FirstOrDefault(w => w.EndsAt > now && w.Status != SocialSessionStatus.Cancelled);

    /// <summary>
    /// Before anything about the Social or its weeks changes: every week open by the clock alone is marked open, so
    /// the change can't close it again. Uncancelling a week before it, or moving that week's end, would otherwise.
    /// </summary>
    /// <returns>The rows this adds; those it changes are already tracked.</returns>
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

    /// <summary>When a time on a date is where the Club is.</summary>
    public DateTimeOffset At(DateOnly date, TimeOnly time) => ClubCalendar.Instant(date, time, zone);

    /// <summary>
    /// Before the Social's settings change to start at <paramref name="startTime"/>: every week that has started is
    /// given all the settings it had, its round and Keep scores among them, so the change reaches only the weeks still
    /// to start. A week still to start that the new start would put in the past (today's, moved earlier than now) keeps
    /// its settings too, so no change starts a week, but follows the Social's round and Keep scores, as every week to
    /// come does. It reaches every week since the first, so it's for a read that holds every row.
    /// </summary>
    /// <returns>The rows this adds; those it changes are already tracked.</returns>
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
    /// A week's own settings: only what differs from the Social's is kept, so what it's set back to follows the
    /// Social again. The times go as a pair, and so do the format and its river start. Its courts are its own when
    /// it picks others, or the same in another order.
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

    /// <summary>The Social's own settings, which a week with nothing of its own has.</summary>
    private WeekSettings Own =>
        new(social.StartTime, social.EndTime, Known(social.CourtIds), social.Format, social.RiverStart, social.Singles);

    /// <summary>These picks, less any id that isn't one of the Club's courts.</summary>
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
