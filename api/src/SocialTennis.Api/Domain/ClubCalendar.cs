namespace SocialTennis.Api.Domain;

public static class ClubCalendar
{
    /// <summary>By the injected clock (ADR-0016).</summary>
    public static DateOnly Today(string timeZone, TimeProvider clock) => DateOf(clock.GetUtcNow(), timeZone);

    /// <summary>The last twelve weeks include today in the Club's time zone.</summary>
    public static DateOnly StatsStart(DateOnly today, bool recent) =>
        recent ? today.AddDays(1 - (12 * 7)) : DateOnly.MinValue;

    public static DateOnly DateOf(DateTimeOffset instant, string timeZone) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(instant, TimeZoneInfo.FindSystemTimeZoneById(timeZone)).DateTime);

    /// <summary>
    /// A time the clocks skip in spring lands just after the gap. A time they pass twice in autumn is the first of the
    /// two.
    /// </summary>
    public static DateTimeOffset Instant(DateOnly date, TimeOnly time, TimeZoneInfo zone)
    {
        var local = date.ToDateTime(time, DateTimeKind.Unspecified);
        var offset = zone.IsAmbiguousTime(local) ? zone.GetAmbiguousTimeOffsets(local).Max()
            : zone.IsInvalidTime(local) ? zone.GetUtcOffset(local.AddDays(-1))
            : zone.GetUtcOffset(local);
        return new DateTimeOffset(local, offset).ToUniversalTime();
    }
}
