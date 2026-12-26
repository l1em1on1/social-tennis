using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

public class CoachingWeeksTests
{
    private static readonly CoachingSession Tuesdays = new()
    {
        Name = "Aces",
        Weekday = Weekday.Tuesday,
        StartTime = new TimeOnly(18, 0),
        EndTime = new TimeOnly(19, 0),
    };

    private static DateTimeOffset Utc(int month, int day, int hour, int minute = 0) => new(2027, month, day, hour, minute, 0, TimeSpan.Zero);

    // 13 July 2027 is a Tuesday, and London an hour ahead of UTC.
    [Theory]
    [InlineData(12, 22, 59, 13)]
    [InlineData(13, 17, 59, 13)]
    [InlineData(13, 18, 0, 20)]
    [InlineData(14, 9, 0, 20)]
    public void The_first_week_is_the_one_not_over_yet_and_the_rest_follow(int day, int hour, int minute, int first)
    {
        var weeks = CoachingWeeks.Upcoming(Tuesdays, "Europe/London", Utc(7, day, hour, minute));

        Assert.Equal(Enumerable.Range(0, CoachingWeeks.Ahead).Select(week => new DateOnly(2027, 7, first).AddDays(7 * week)), weeks);
    }

    [Fact]
    public void A_week_starts_by_the_Clubs_clock_either_side_of_a_change()
    {
        // The clocks go back on Sunday 31 October.
        Assert.False(CoachingWeeks.HasStarted(Tuesdays, new DateOnly(2027, 10, 26), "Europe/London", Utc(10, 26, 16, 59)));
        Assert.True(CoachingWeeks.HasStarted(Tuesdays, new DateOnly(2027, 10, 26), "Europe/London", Utc(10, 26, 17)));
        Assert.False(CoachingWeeks.HasStarted(Tuesdays, new DateOnly(2027, 11, 2), "Europe/London", Utc(11, 2, 17, 59)));
        Assert.True(CoachingWeeks.HasStarted(Tuesdays, new DateOnly(2027, 11, 2), "Europe/London", Utc(11, 2, 18)));
    }
}
