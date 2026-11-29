using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

/// <summary>What counts on a date, and the time everyone in a Game shares (#276).</summary>
public class FreeTimeTests
{
    // 2 Dec 2026 is a Wednesday.
    private static readonly DateOnly Wednesday = new(2026, 12, 2);

    private static TimeOnly At(int hour, int minute = 0) => new(hour, minute);

    private static FreeWindow Window(int from, int to) => new(At(from), At(to));

    /// <summary>The days picked, each with its own time or none for the default, and the default times.</summary>
    private static PlayerFreeTime Picked(Dictionary<DateOnly, FreeWindow?> days, params (Weekday Day, FreeWindow Window)[] defaults) =>
        new(days, defaults.ToDictionary(d => d.Day, d => d.Window));

    [Fact]
    public void A_picked_day_takes_its_weekdays_default_time()
    {
        var time = Picked(new() { [Wednesday] = null, [Wednesday.AddDays(3)] = null }, (Weekday.Wednesday, Window(18, 22)));

        Assert.Equal(Window(18, 22), time.On(Wednesday));
        // Saturday has no default: any time.
        Assert.Equal(FreeWindow.AnyTime, time.On(Wednesday.AddDays(3)));
    }

    [Fact]
    public void A_picked_days_own_time_wins_over_the_default()
    {
        var time = Picked(
            new() { [Wednesday] = FreeWindow.AnyTime, [Wednesday.AddDays(7)] = Window(9, 12) },
            (Weekday.Wednesday, Window(18, 22)));

        Assert.Equal(FreeWindow.AnyTime, time.On(Wednesday));
        Assert.Equal(Window(9, 12), time.On(Wednesday.AddDays(7)));
    }

    [Fact]
    public void A_day_not_picked_isnt_free_whatever_the_defaults_say()
    {
        var time = Picked(new() { [Wednesday] = null }, (Weekday.Thursday, Window(18, 22)));

        Assert.Null(time.On(Wednesday.AddDays(1)));
        Assert.Null(time.On(Wednesday.AddDays(7)));
    }

    [Fact]
    public void Default_times_alone_arent_given()
    {
        Assert.False(Picked(new(), (Weekday.Wednesday, Window(18, 22))).Given);
        Assert.True(Picked(new() { [Wednesday] = null }).Given);
    }

    [Fact]
    public void Windows_overlap_where_both_are_free()
    {
        Assert.Equal(Window(19, 21), Window(18, 21).Overlap(Window(19, 22)));
        Assert.Equal(Window(18, 21), FreeWindow.AnyTime.Overlap(Window(18, 21)));
        Assert.Equal(Window(18, 21), Window(18, 21).Overlap(FreeWindow.AnyTime));
        Assert.Equal(FreeWindow.AnyTime, FreeWindow.AnyTime.Overlap(FreeWindow.AnyTime));
    }

    [Fact]
    public void Windows_that_only_touch_or_miss_dont_overlap()
    {
        Assert.Null(Window(18, 20).Overlap(Window(20, 22)));
        Assert.Null(Window(9, 12).Overlap(Window(18, 22)));
    }

    [Fact]
    public void Shared_days_are_those_every_Player_picked_with_the_time_they_all_share()
    {
        var saturday = Wednesday.AddDays(3);
        var una = Picked(new() { [Wednesday] = null, [saturday] = null }, (Weekday.Wednesday, Window(18, 22)));
        var vic = Picked(new() { [Wednesday] = Window(19, 23), [Wednesday.AddDays(1)] = null, [saturday] = Window(10, 12) });
        var wes = Picked(new() { [Wednesday] = null, [saturday] = null }, (Weekday.Saturday, Window(11, 18)));

        var shared = FreeTime.Shared([una, vic, wes], Wednesday, Wednesday.AddDays(6));

        Assert.Equal([(Wednesday, Window(19, 22)), (saturday, Window(11, 12))], shared);
    }

    [Fact]
    public void A_day_whose_windows_dont_overlap_isnt_shared()
    {
        var mornings = Picked(new() { [Wednesday] = Window(9, 12) });
        var evenings = Picked(new() { [Wednesday] = null }, (Weekday.Wednesday, Window(18, 22)));

        Assert.Empty(FreeTime.Shared([mornings, evenings], Wednesday, Wednesday));
    }

    [Fact]
    public void Shared_days_run_from_the_first_day_to_the_last_only()
    {
        var days = Enumerable.Range(-1, 5).ToDictionary(offset => Wednesday.AddDays(offset), _ => (FreeWindow?)null);
        var always = Picked(days);

        var shared = FreeTime.Shared([always, always], Wednesday, Wednesday.AddDays(2));

        Assert.Equal([Wednesday, Wednesday.AddDays(1), Wednesday.AddDays(2)], shared.Select(day => day.Date));
        Assert.Empty(FreeTime.Shared([], Wednesday, Wednesday.AddDays(2)));
    }

    [Fact]
    public void Weekdays_run_Monday_to_Sunday()
    {
        Assert.Equal(Weekday.Wednesday, Weekdays.Of(Wednesday));
        Assert.Equal(Weekday.Sunday, Weekdays.Of(new DateOnly(2026, 12, 6)));
        Assert.Equal(Weekday.Monday, Weekdays.Of(new DateOnly(2026, 12, 7)));
    }
}
