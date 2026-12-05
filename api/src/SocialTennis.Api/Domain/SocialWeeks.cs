namespace SocialTennis.Api.Domain;

/// <summary>A week's settings: the Social's, with whatever that week changed for itself.</summary>
/// <param name="Courts">The courts it picks (#352), the top court first: a value, so two settings compare by them.</param>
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
/// <param name="Picks">
/// The courts it picks (#352), the top court first, as its settings do, less any it was played without that have
/// opened since (<see cref="SocialSession.PlayedWithout"/>).
/// </param>
/// <param name="Courts">
/// The courts it's played on, the top court first: those it picks, less any disabled before it started. Its places and
/// draw are cut by how many.
/// </param>
/// <param name="Closed">Those it picks that it plays without: disabled before it started, and still disabled.</param>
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
    IReadOnlyList<Guid> Picks,
    IReadOnlyList<Guid> Courts,
    IReadOnlyList<Guid> Closed);

/// <summary>
/// The weeks of one Social (#15, ADR-0038), worked out on read from its settings, the rows of the weeks with
/// something of their own (<see cref="SocialSession"/>), the Club's time zone and the clock (ADR-0016). Nothing
/// runs in the background: a week opens because the clock says the week before it has ended.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Its weeks</b> are the dates on its weekday from <see cref="Social.FirstDate"/>, as far as
/// <see cref="Social.WeeksAhead"/> weeks past today. Once it has ended, only those that had started by then. A row
/// further off than that, saved when they ran a year ahead (#342), is kept, and is a week again once in range.</item>
/// <item><b>A week opens for replies when the one before it ends</b>, at that week's end time in the Club's time
/// zone. A cancelled week counts as ended, so the week after it opens when the last one played ends. The first
/// week, with none before it, is open from the start. A manager can open any week early, and a week once open
/// stays open until it starts (<see cref="KeepOpen"/>).</item>
/// <item><b>A week's settings</b> are the Social's, except those it changed for itself.</item>
/// <item><b>A week plays on the courts it picks</b>, less any disabled before it started (#352): one disabled while
/// it's under way, or after it was played, stays. Enabling a court again brings it back to the weeks still to start;
/// those that started while it was disabled are still played without it (<see cref="KeepCourts"/>). An id that
/// isn't one of the Club's courts is left out here, the one place, so a week's courts, their count and its draw's
/// numbers agree.</item>
/// </list>
/// </remarks>
public sealed class SocialWeeks
{
    private readonly Social social;
    private readonly Dictionary<DateOnly, SocialSession> rows;
    private readonly TimeZoneInfo zone;
    private readonly IReadOnlyDictionary<Guid, Court> courts;

    /// <param name="courts">The Club's courts by id, disabled ones among them.</param>
    public SocialWeeks(Social social, IEnumerable<SocialSession> rows, string timeZone, IReadOnlyDictionary<Guid, Court> courts)
    {
        this.social = social;
        this.rows = rows.ToDictionary(r => r.Date);
        zone = TimeZoneInfo.FindSystemTimeZoneById(timeZone);
        this.courts = courts;
    }

    /// <summary>Every week there is now, first first.</summary>
    public IReadOnlyList<SocialWeek> All(DateTimeOffset now) => Through(LastIn(now), now);

    /// <summary>
    /// The weeks still to start, soonest first, and those past the range up to the furthest with a row of its own
    /// (#342): one saved when the weeks ran a year ahead isn't a week yet, but will be, so a change to every week to
    /// come must reach it too.
    /// </summary>
    public IReadOnlyList<SocialWeek> ToStart(DateTimeOffset now) =>
        [.. Through(rows.Keys.Append(LastIn(now)).Max(), now).Where(w => w.StartsAt > now)];

    /// <summary>The last date in range: <see cref="Social.WeeksAhead"/> weeks past today, where the Club is.</summary>
    private DateOnly LastIn(DateTimeOffset now) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(now, zone).DateTime).AddDays(7 * Social.WeeksAhead);

    /// <summary>Its weeks as far as <paramref name="last"/>, as they stand at <paramref name="now"/>.</summary>
    private List<SocialWeek> Through(DateOnly last, DateTimeOffset now)
    {
        var weeks = new List<SocialWeek>();
        // When the last week played before this one ends: none before the first, so it's open from the start.
        DateTimeOffset? before = null;
        for (var date = social.FirstDate; date <= last; date = date.AddDays(7))
        {
            rows.TryGetValue(date, out var row);
            var settings = SettingsOf(row);
            var startsAt = ClubCalendar.Instant(date, settings.StartTime, zone);
            if (startsAt >= social.EndedAt)
            {
                break;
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
            var picks = settings.Courts.Ids.Where(id => row?.PlayedWithout?.Contains(id) != true).ToList();
            var closed = picks.Where(id => courts[id].DisabledAt < startsAt).ToList();
            var playing = picks.Where(id => !closed.Contains(id)).ToList();
            weeks.Add(new SocialWeek(date, settings, round, scores, row?.Note, startsAt, endsAt, status, changed, picks, playing, closed));
            if (status != SocialSessionStatus.Cancelled)
            {
                before = endsAt;
            }
        }

        return weeks;
    }

    /// <summary>The week on this date, or none if it isn't one of its weeks.</summary>
    public SocialWeek? Week(DateOnly date, DateTimeOffset now) => All(now).SingleOrDefault(w => w.Date == date);

    /// <summary>The weeks not over yet, soonest first: the one being played, and those to come, cancelled or not.</summary>
    public IReadOnlyList<SocialWeek> Upcoming(DateTimeOffset now) => [.. All(now).Where(w => w.EndsAt > now)];

    /// <summary>The weeks over, the latest first: played or cancelled.</summary>
    public IReadOnlyList<SocialWeek> Past(DateTimeOffset now) => [.. All(now).Where(w => w.EndsAt <= now).Reverse()];

    /// <summary>
    /// The next week to be played, or being played: none once it has ended, nor while every week in range is cancelled.
    /// </summary>
    public SocialWeek? Next(DateTimeOffset now) =>
        All(now).FirstOrDefault(w => w.EndsAt > now && w.Status != SocialSessionStatus.Cancelled);

    /// <summary>
    /// Before anything about the Social or its weeks changes: every week open by the clock alone is marked open, so
    /// the change can't close it again. Uncancelling a week before it, or moving that week's end, would otherwise.
    /// </summary>
    /// <returns>The rows this adds; those it changes are already tracked.</returns>
    public IReadOnlyList<SocialSession> KeepOpen(DateTimeOffset now)
    {
        var added = new List<SocialSession>();
        foreach (var week in All(now).Where(w => w.Status == SocialSessionStatus.Open))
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
    /// come does.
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
    /// Before a disabled court is enabled again (#352): every week that started while it was disabled, and so was played
    /// without it, is still played without it (<see cref="SocialSession.PlayedWithout"/>), so enabling it brings it back
    /// only to the weeks still to start. Nothing else of the week changes: its picks, the other courts closed for it, and
    /// whether it's a week of its own stay as they were.
    /// </summary>
    /// <returns>The rows this adds; those it changes are already tracked.</returns>
    public IReadOnlyList<SocialSession> KeepCourts(DateTimeOffset now, Guid courtId)
    {
        var added = new List<SocialSession>();
        foreach (var week in All(now).Where(w => w.StartsAt <= now && w.Closed.Contains(courtId)).ToList())
        {
            var row = RowFor(week.Date, added);
            row.PlayedWithout = [.. row.PlayedWithout ?? [], courtId];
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
