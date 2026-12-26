namespace SocialTennis.Api.Domain;

public static class CoachingWeeks
{
    /// <summary>How many weeks a session shows, the one being held included.</summary>
    public const int Ahead = 4;

    public static IReadOnlyList<DateOnly> Upcoming(CoachingSession session, string timeZone, DateTimeOffset now)
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById(timeZone);
        var today = ClubCalendar.DateOf(now, timeZone);
        var first = today.AddDays(((int)session.Weekday - (int)Weekdays.Of(today) + 7) % 7);
        if (ClubCalendar.Instant(first, session.EndTime, zone) <= now)
        {
            first = first.AddDays(7);
        }

        return [.. Enumerable.Range(0, Ahead).Select(week => first.AddDays(7 * week))];
    }

    public static bool HasStarted(CoachingSession session, DateOnly date, string timeZone, DateTimeOffset now) =>
        ClubCalendar.Instant(date, session.StartTime, TimeZoneInfo.FindSystemTimeZoneById(timeZone)) <= now;
}
