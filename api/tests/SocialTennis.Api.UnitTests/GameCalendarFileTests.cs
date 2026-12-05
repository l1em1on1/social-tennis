using System.Globalization;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.UnitTests;

/// <summary>
/// The calendar file the Game-date-agreed email carries (#22) is the one the web's "Add to calendar" gives (#9,
/// #276): the same cases as <c>web/e2e/calendar.spec.ts</c>, and whole files the web's <c>gameCalendarFile</c> made
/// (folding, escaping, a time the clocks pass twice), copied here as it printed them.
/// </summary>
public class GameCalendarFileTests
{
    private static readonly DateTimeOffset Now = new(2030, 11, 30, 12, 34, 56, 789, TimeSpan.Zero);

    private static GameCalendarEvent Game(
        string date, string? startTime, string timeZone = "Europe/London", int setsPerGame = 1, string? court = null) =>
        new(
            Guid.Parse("00000000-0000-4000-8000-000000000001"),
            DateOnly.Parse(date, CultureInfo.InvariantCulture),
            startTime is null ? null : TimeOnly.Parse(startTime, CultureInfo.InvariantCulture),
            timeZone,
            setsPerGame,
            "Tennis: Una v Vic",
            "Arranging, Riverside Tennis Club. Division 1, Stage 1.",
            court);

    /// <summary>The event's start and end lines, as the file gives them.</summary>
    private static string[] Times(GameCalendarEvent game) =>
        [.. GameCalendarFile.Write(game, Now).Split("\r\n").Where(line => line.StartsWith("DTSTART", StringComparison.Ordinal) || line.StartsWith("DTEND", StringComparison.Ordinal))];

    [Fact]
    public void A_Game_with_a_start_time_is_an_event_then_an_hour_for_one_set_given_in_UTC_from_the_Clubs_time()
    {
        Assert.Equal(["DTSTART:20301212T190000Z", "DTEND:20301212T200000Z"], Times(Game("2030-12-12", "19:00")));
    }

    [Fact]
    public void On_summer_time_the_hour_moves_and_best_of_three_takes_two_hours()
    {
        Assert.Equal(["DTSTART:20300715T173000Z", "DTEND:20300715T193000Z"], Times(Game("2030-07-15", "18:30", setsPerGame: 3)));
    }

    [Fact]
    public void A_Club_in_another_time_zone_gives_its_own_clocks_time_past_midnight_in_UTC()
    {
        Assert.Equal(["DTSTART:20301213T003000Z", "DTEND:20301213T013000Z"], Times(Game("2030-12-12", "19:30", "America/New_York")));
    }

    [Theory]
    // London goes forward at 01:00 GMT on 30 March 2031: 00:30 is still GMT, 03:30 is summer time, and 01:30 never
    // happens, so it comes out an hour later, at 02:30 summer time.
    [InlineData("2031-03-30", "00:30", "Europe/London", "DTSTART:20310330T003000Z")]
    [InlineData("2031-03-30", "03:30", "Europe/London", "DTSTART:20310330T023000Z")]
    [InlineData("2031-03-30", "01:30", "Europe/London", "DTSTART:20310330T013000Z")]
    // New York goes forward at 02:00 on 9 March 2031: 02:30 is skipped, and comes out at 03:30 too.
    [InlineData("2031-03-09", "02:30", "America/New_York", "DTSTART:20310309T073000Z")]
    [InlineData("2031-03-09", "03:30", "America/New_York", "DTSTART:20310309T073000Z")]
    public void On_the_day_the_clocks_change_each_time_comes_out_as_a_clock_shows_it(string date, string time, string zone, string start)
    {
        Assert.Equal(start, Times(Game(date, time, zone))[0]);
    }

    [Fact]
    public void A_Game_arranged_before_start_times_stays_an_all_day_event()
    {
        Assert.Equal(["DTSTART;VALUE=DATE:20301212", "DTEND;VALUE=DATE:20301213"], Times(Game("2030-12-12", null)));
    }

    [Fact]
    public void The_file_is_the_webs_own_folded_at_75_octets_with_its_text_escaped()
    {
        var game = new GameCalendarEvent(
            Guid.Parse("0b5e2c4a-1f7d-4e8a-9c3b-6d2f1a0e9b87"),
            new DateOnly(2030, 12, 12),
            new TimeOnly(19, 0),
            "Europe/London",
            1,
            GameCalendarFile.Summary([["Zoë Ångström-Fairweather", "Bartholomew Featherstonehaugh"], ["Una Vic, Wes; Xan"]]),
            GameCalendarFile.Description("Summer Ladder", "Riverside Tennis Club", 2, 3),
            "6 - astro, by the café\\back");

        Assert.Equal(
            "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Hits & Giggles//Tennis leagues//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\nBEGIN:VEVENT\r\nUID:0b5e2c4a-1f7d-4e8a-9c3b-6d2f1a0e9b87@hitsandgiggles\r\nDTSTAMP:20301130T123456Z\r\nDTSTART:20301212T190000Z\r\nDTEND:20301212T200000Z\r\nSUMMARY:Tennis: Zoë Ångström-Fairweather & Bartholomew Featherstonehaugh\r\n  v Una Vic\\, Wes\\; Xan\r\nLOCATION:6 - astro\\, by the café\\\\back\r\nDESCRIPTION:Summer Ladder\\, Riverside Tennis Club. Division 2\\, Stage 3.\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n",
            GameCalendarFile.Write(game, Now));
    }

    [Fact]
    public void An_all_day_file_with_no_Court_has_no_location()
    {
        Assert.Equal(
            "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Hits & Giggles//Tennis leagues//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\nBEGIN:VEVENT\r\nUID:00000000-0000-4000-8000-000000000001@hitsandgiggles\r\nDTSTAMP:20301130T123456Z\r\nDTSTART;VALUE=DATE:20310330\r\nDTEND;VALUE=DATE:20310331\r\nSUMMARY:Tennis: Una v Vic\r\nDESCRIPTION:Arranging\\, Riverside Tennis Club. Division 1\\, Stage 1.\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n",
            GameCalendarFile.Write(Game("2031-03-30", null, setsPerGame: 3), Now));
    }

    [Fact]
    public void A_time_the_clocks_pass_twice_is_read_as_the_web_reads_it_and_a_newline_is_escaped()
    {
        // New York goes back at 02:00 on 2 November 2031, so 01:30 comes twice; the web takes the first (daylight time).
        var newYork = Game("2031-11-02", "01:30", "America/New_York", 3, court: "") with
        {
            GameId = Guid.Parse("00000000-0000-4000-8000-000000000002"),
            Description = "Line one\nline two",
        };
        Assert.Equal(
            "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Hits & Giggles//Tennis leagues//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\nBEGIN:VEVENT\r\nUID:00000000-0000-4000-8000-000000000002@hitsandgiggles\r\nDTSTAMP:20301130T123456Z\r\nDTSTART:20311102T053000Z\r\nDTEND:20311102T073000Z\r\nSUMMARY:Tennis: Una v Vic\r\nDESCRIPTION:Line one\\nline two\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n",
            GameCalendarFile.Write(newYork, Now));

        // London goes back at 02:00 summer time on 26 October 2031; there the web takes the second (GMT).
        var london = Game("2031-10-26", "01:30", court: "C") with
        {
            GameId = Guid.Parse("00000000-0000-4000-8000-000000000003"),
            Description = "D",
        };
        Assert.Equal(
            "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Hits & Giggles//Tennis leagues//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\nBEGIN:VEVENT\r\nUID:00000000-0000-4000-8000-000000000003@hitsandgiggles\r\nDTSTAMP:20301130T123456Z\r\nDTSTART:20311026T013000Z\r\nDTEND:20311026T023000Z\r\nSUMMARY:Tennis: Una v Vic\r\nLOCATION:C\r\nDESCRIPTION:D\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n",
            GameCalendarFile.Write(london, Now));
    }
}
