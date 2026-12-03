using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

/// <summary>When a time on a date is where the Club is (#15, ADR-0016): a Social's week starts and ends then.</summary>
public class ClubCalendarTests
{
    private static readonly TimeZoneInfo London = TimeZoneInfo.FindSystemTimeZoneById("Europe/London");

    private static DateTimeOffset Utc(int month, int day, int hour, int minute = 0) => new(2027, month, day, hour, minute, 0, TimeSpan.Zero);

    [Fact]
    public void A_time_in_summer_is_an_hour_ahead_of_UTC_and_in_winter_isnt()
    {
        Assert.Equal(Utc(7, 13, 18), ClubCalendar.Instant(new DateOnly(2027, 7, 13), new TimeOnly(19, 0), London));
        Assert.Equal(Utc(1, 12, 19), ClubCalendar.Instant(new DateOnly(2027, 1, 12), new TimeOnly(19, 0), London));
    }

    [Fact]
    public void A_time_the_clocks_skip_lands_just_after_the_gap()
    {
        // 28 March 2027: 01:00 GMT becomes 02:00 BST, so there is no 01:30.
        var instant = ClubCalendar.Instant(new DateOnly(2027, 3, 28), new TimeOnly(1, 30), London);

        Assert.Equal(Utc(3, 28, 1, 30), instant);
        Assert.Equal(new TimeOnly(2, 30), TimeOnly.FromDateTime(TimeZoneInfo.ConvertTime(instant, London).DateTime));
    }

    [Fact]
    public void A_time_the_clocks_pass_twice_is_the_first()
    {
        // 31 October 2027: 02:00 BST becomes 01:00 GMT, so 01:30 comes twice; the first is on summer time.
        Assert.Equal(Utc(10, 31, 0, 30), ClubCalendar.Instant(new DateOnly(2027, 10, 31), new TimeOnly(1, 30), London));
    }
}
