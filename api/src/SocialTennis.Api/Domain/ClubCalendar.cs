namespace SocialTennis.Api.Domain;

/// <summary>The Club's calendar (ADR-0016): what day it is where the Club is.</summary>
public static class ClubCalendar
{
    /// <summary>Today's date in the Club's <paramref name="timeZone"/>, by the injected clock.</summary>
    public static DateOnly Today(string timeZone, TimeProvider clock) => DateOf(clock.GetUtcNow(), timeZone);

    /// <summary>The date it was at <paramref name="instant"/> in the Club's <paramref name="timeZone"/>.</summary>
    public static DateOnly DateOf(DateTimeOffset instant, string timeZone) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(instant, TimeZoneInfo.FindSystemTimeZoneById(timeZone)).DateTime);

    /// <summary>
    /// The moment a time on a date is where the Club is: when a Social's week starts or ends. A time the clocks
    /// skip in spring is read on the clock before the change, so it lands just after the gap. A time they pass twice
    /// in autumn is the first of the two.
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
