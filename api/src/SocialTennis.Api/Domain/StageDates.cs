namespace SocialTennis.Api.Domain;

public static class StageDates
{
    /// <summary>
    /// From the League alone, so starting it late doesn't move the Stage. A Stage of n months ends the day before the
    /// same day n months on. From the 31st, a shorter month clamps (.NET's AddMonths), so 31 Jan runs to 27 Feb.
    /// </summary>
    public static (DateOnly Start, DateOnly End) First(DateOnly leagueStart, DateOnly leagueEnd, StageLength length)
    {
        var next = length.Unit == StageLengthUnit.Weeks
            ? leagueStart.AddDays(7 * length.Count)
            : leagueStart.AddMonths(length.Count);
        var end = next.AddDays(-1);
        return (leagueStart, end > leagueEnd ? leagueEnd : end);
    }

    /// <summary>
    /// From the day after the previous Stage's end date, however late that Stage closes. Null once the League's end date
    /// leaves no day for one. Months clamp as in
    /// <see cref="First"/>, so a Stage from the 31st drifts to the 28th after February.
    /// </summary>
    public static (DateOnly Start, DateOnly End)? Next(DateOnly previousEnd, DateOnly leagueEnd, StageLength length)
    {
        var start = previousEnd.AddDays(1);
        return start > leagueEnd ? null : First(start, leagueEnd, length);
    }

    /// <summary>
    /// The one place that says so, by the end of that day where the Club is (ADR-0016). It locks nothing: a Stage stays
    /// open until it closes.
    /// </summary>
    public static bool DeadlinePassed(DateOnly endDate, string timeZone, TimeProvider clock) =>
        ClubCalendar.Today(timeZone, clock) > endDate;

    /// <summary>How many days, today's among them, a Player can pick from once a Stage is held up.</summary>
    public const int HeldUpDaysToPick = 7;

    /// <summary>
    /// Once the deadline has passed with the Stage still open, its Games are late, so it's the next week from today, to
    /// be played soon. Never past the League's end.
    /// </summary>
    public static DateOnly LastDayToPick(DateOnly endDate, DateOnly leagueEnd, string timeZone, TimeProvider clock)
    {
        var today = ClubCalendar.Today(timeZone, clock);
        if (today <= endDate)
        {
            return endDate;
        }
        var week = today.AddDays(HeldUpDaysToPick - 1);
        return week < leagueEnd ? week : leagueEnd;
    }
}
