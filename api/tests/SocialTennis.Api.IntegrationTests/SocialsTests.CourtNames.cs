using System.Net;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Court names (the owner, 2026-12-03, #120): the usual ones on a Social, which a week changes for itself as it changes
/// its courts, and the names its draw and its members' rounds give each court.
/// </summary>
public partial class SocialsTests
{
    private static readonly string[] UsualNames = ["Astro 3", "", "Clubhouse"];

    private static readonly string[] UsualNamesAsTyped = ["  Astro 3 ", "", "Clubhouse", " "];

    private static readonly string[] RenamedNames = ["Astro 1", "Astro 2", "Clubhouse"];

    private static readonly string[] WeeksOwnNames = ["Court 9", "", "Clubhouse"];

    private static readonly string[] CourtNineAlone = ["Court 9"];

    private static readonly string[] AstroThreeAlone = ["Astro 3"];

    private static readonly string[] AllNamed = ["Astro 3", "Astro 4", "Clubhouse"];

    private static readonly string[] TooLong = [new string('c', 51)];

    private static readonly string[] LongestTrimmed = [$" {new string('c', 50)} "];

    private static readonly string[] WithATab = ["Court\t3"];

    private static readonly string[] OneTooMany = [.. Enumerable.Repeat("C", 31)];

    [Fact]
    public async Task A_Social_names_its_courts_and_a_week_changes_them_for_itself_as_it_changes_its_courts()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId, With(Settings(), ("courtNames", UsualNamesAsTyped)));

        // Trimmed, and no unnamed courts at the end; court 2 has no name. Every week has them.
        Assert.Equal(UsualNames, (await SocialAsync(manager, created.Id)).CourtNames);
        var week = await SessionAsync(manager, created.Id, Week(1));
        Assert.Equal(UsualNames, week.CourtNames);
        Assert.False(week.Changed);

        // A week of its own names; set back to the Social's, it follows the Social again.
        (await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courtNames", CourtNineAlone)))).EnsureSuccessStatusCode();
        week = await SessionAsync(manager, created.Id, Week(1));
        Assert.Equal(CourtNineAlone, week.CourtNames);
        Assert.True(week.Changed);
        Assert.Equal(UsualNames, (await SessionAsync(manager, created.Id, Week(2))).CourtNames);
        (await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courtNames", UsualNames)))).EnsureSuccessStatusCode();
        Assert.False((await SessionAsync(manager, created.Id, Week(1))).Changed);

        // A week of one court, named as the Social names court 1, follows its names; one of its own doesn't.
        (await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courts", 1), ("courtNames", AstroThreeAlone)))).EnsureSuccessStatusCode();
        (await EditWeekAsync(manager, created.Id, Week(2), With(WeekSettings(), ("courtNames", WeeksOwnNames)))).EnsureSuccessStatusCode();

        // The Social renames its courts on the night: the weeks to come follow, except what one named for itself, and
        // the week under way keeps what it had.
        factory.Clock.Now = London(Today, 19, 30);
        (await UpdateAsync(manager, created.Id, With(Settings(), ("courtNames", RenamedNames)))).EnsureSuccessStatusCode();
        Assert.Equal(UsualNames, (await SessionAsync(manager, created.Id, Today)).CourtNames);
        Assert.Equal(RenamedNames, (await SessionAsync(manager, created.Id, Week(1))).CourtNames);
        Assert.Equal(WeeksOwnNames, (await SessionAsync(manager, created.Id, Week(2))).CourtNames);
        Assert.Equal(RenamedNames, (await SessionAsync(manager, created.Id, Week(3))).CourtNames);

        // Left out, there are none.
        (await UpdateAsync(manager, created.Id, Settings())).EnsureSuccessStatusCode();
        Assert.Empty((await SocialAsync(manager, created.Id)).CourtNames);
    }

    [Fact]
    public async Task A_court_name_is_up_to_50_characters_one_a_court()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);

        Assert.Equal(["courtNames"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("courtNames", TooLong)))));
        Assert.Equal(["courtNames"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("courtNames", OneTooMany)))));
        Assert.Equal(["courtNames"], await ErrorKeysAsync(await UpdateAsync(manager, created.Id, With(Settings(), ("courtNames", WithATab)))));
        Assert.Equal(["courtNames"], await ErrorKeysAsync(await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courtNames", TooLong)))));
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courtNames", LongestTrimmed)))).StatusCode);
    }

    [Fact]
    public async Task The_draw_names_each_court_by_the_weeks_names_and_so_do_a_members_rounds()
    {
        // Ten on three courts: two of doubles, and B and E take turns on the singles court, court 3.
        var (_, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJ", "BE", ("singles", "Allowed"), ("courtNames", UsualNames));
        await MadeDrawAsync(manager, socialId, Today);

        var draw = await DrawAsync(people['A'].Client, socialId, Today);
        Assert.All(draw.Rounds, round => Assert.Equal(["Astro 3", null, "Clubhouse"], round.Games.Select(g => g.CourtName)));
        var b = (await YourAsync(people['B'], socialId, Today)).Rounds;
        Assert.All(b.Where(r => r.Singles), round => Assert.Equal((3, "Clubhouse"), (round.Court, round.CourtName)));

        // Renamed for the week, the draw follows, and needn't be made again.
        (await EditWeekAsync(manager, socialId, Today, With(WeekSettings(), ("singles", "Allowed"), ("courtNames", AllNamed)))).EnsureSuccessStatusCode();
        draw = await DrawAsync(people['A'].Client, socialId, Today);
        Assert.False(draw.OutOfDate);
        Assert.Equal(AllNamed, draw.Rounds[0].Games.Select(g => g.CourtName));
    }
}
