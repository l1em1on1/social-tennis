using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Times of day (#276; owner, 2026-11-29): a Player's default time for each
/// weekday, the days they pick, each at the default or a time of its own, the
/// times everyone in a Game shares, and the agreed start time. The Stage is
/// July and today is 11 July; the year moves, so weekdays are worked out.
/// </summary>
public partial class ScoreTests
{
    private static TimeOnly At(int hour, int minute = 0) => new(hour, minute);

    /// <summary>The weekday of a July date, as the API spells it.</summary>
    private static string WeekdayOf(int day) => Weekdays.Of(On(7, day)).ToString();

    /// <summary>A default time for the weekday of a July date.</summary>
    private static object Default(int julyDay, string? from = null, string? to = null) => new { weekday = WeekdayOf(julyDay), from, to };

    /// <summary>A July day picked at its default time, any time, or its own window.</summary>
    private static object Pick(int julyDay, string times = "Default", string? from = null, string? to = null) => new { date = Day(7, julyDay), times, from, to };

    private static object PickWindow(int julyDay, string from, string to) => Pick(julyDay, "Window", from, to);

    private static async Task<DefaultTimes> DefaultTimesOfAsync((HttpClient Client, Guid PlayerId) player) =>
        (await player.Client.GetFromJsonAsync<DefaultTimes>($"/players/{player.PlayerId}/default-times"))!;

    private static SharedTime Shared(int julyDay, TimeOnly? from = null, TimeOnly? to = null) => new(On(7, julyDay), from, to);

    [Fact]
    public async Task Default_times_set_the_time_of_a_picked_day_and_never_make_a_day_free()
    {
        var game = await SinglesAsync(OneSetOf6);

        // Una: the weekday of 15 July in the evening by default; she picks the 15th and the 18th.
        (await DefaultTimesAsync(game.Una, Default(15, "18:00", "22:00"))).EnsureSuccessStatusCode();
        Assert.Equal([new WeekdayTimes(Weekdays.Of(On(7, 15)), At(18), At(22))], (await DefaultTimesOfAsync(game.Una)).Days);
        (await SetDaysAsync(game.Una, game.LeagueId, [Pick(15), Pick(18)])).EnsureSuccessStatusCode();
        Assert.Equal(
            [new AvailabilityDay(On(7, 15), DayTimes.Default, At(18), At(22)), new AvailabilityDay(On(7, 18), DayTimes.Default, null, null)],
            (await FreeDaysOfAsync(game.Una, game.LeagueId)).Days);

        // Vic's default times alone don't say he's free: he hasn't picked a day.
        (await DefaultTimesAsync(game.Vic, Default(15, "19:00", "23:00"))).EnsureSuccessStatusCode();
        Assert.Equal(["Vic"], (await GameAsync(game.Una.Client, game.GameId)).Availability!.NotGiven.Select(name => name.Split(' ')[0]));
        // He picks the 15th and the 22nd. The 22nd has Una's default weekday, but she didn't pick it.
        (await SetDaysAsync(game.Vic, game.LeagueId, [Pick(15), Pick(22)])).EnsureSuccessStatusCode();
        var availability = (await GameAsync(game.Vic.Client, game.GameId)).Availability!;
        Assert.Empty(availability.NotGiven);
        Assert.Equal([Shared(15, At(19), At(22))], availability.Shared);

        // A change of default reaches the days picked at the default; none at all is any time.
        (await DefaultTimesAsync(game.Una)).EnsureSuccessStatusCode();
        Assert.Empty((await DefaultTimesOfAsync(game.Una)).Days);
        Assert.Equal([Shared(15, At(19), At(23))], (await GameAsync(game.Vic.Client, game.GameId)).Availability!.Shared);
    }

    [Fact]
    public async Task A_picked_days_own_time_wins_over_the_default()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await DefaultTimesAsync(game.Vic, Default(15, "18:00", "22:00"))).EnsureSuccessStatusCode();
        (await SetDaysAsync(game.Una, game.LeagueId, [PickWindow(15, "10:00", "12:00")])).EnsureSuccessStatusCode();

        // Vic's 15th at his default, the evening, misses Una's morning.
        (await SetDaysAsync(game.Vic, game.LeagueId, [Pick(15)])).EnsureSuccessStatusCode();
        Assert.Empty((await GameAsync(game.Una.Client, game.GameId)).Availability!.Shared);
        // Any time, whatever his default says: the morning suits both.
        (await SetDaysAsync(game.Vic, game.LeagueId, [Pick(15, "AnyTime")])).EnsureSuccessStatusCode();
        Assert.Equal([Shared(15, At(10), At(12))], (await GameAsync(game.Una.Client, game.GameId)).Availability!.Shared);

        Assert.Equal([new AvailabilityDay(On(7, 15), DayTimes.Window, At(10), At(12))], (await FreeDaysOfAsync(game.Una, game.LeagueId)).Days);
        Assert.Equal([new AvailabilityDay(On(7, 15), DayTimes.AnyTime, null, null)], (await FreeDaysOfAsync(game.Vic, game.LeagueId)).Days);
    }

    [Fact]
    public async Task A_day_whose_times_dont_overlap_isnt_shared()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await SetDaysAsync(game.Una, game.LeagueId, [PickWindow(20, "09:00", "12:00"), PickWindow(21, "09:00", "12:00")])).EnsureSuccessStatusCode();
        // 20 July only touches at noon; 21 July overlaps for an hour.
        (await SetDaysAsync(game.Vic, game.LeagueId, [PickWindow(20, "12:00", "15:00"), PickWindow(21, "11:00", "15:00")])).EnsureSuccessStatusCode();

        Assert.Equal([Shared(21, At(11), At(12))], (await GameAsync(game.Una.Client, game.GameId)).Availability!.Shared);
    }

    [Fact]
    public async Task A_doubles_Game_shares_the_time_all_four_are_free()
    {
        var (manager, clubId) = await ClubAsync();
        var leagueId = await LeagueAsync(manager, clubId, OneSetOf6, type: "DoublesMix");
        var players = new List<(HttpClient Client, Guid PlayerId)>();
        foreach (var name in new[] { "Ann", "Bob", "Cat", "Dan" })
        {
            players.Add(await ParticipantAsync(manager, clubId, leagueId, name));
        }
        foreach (var (first, second) in new[] { (0, 1), (2, 3) })
        {
            (await manager.PostAsJsonAsync($"/leagues/{leagueId}/teams", new { firstPlayerId = players[first].PlayerId, secondPlayerId = players[second].PlayerId }))
                .EnsureSuccessStatusCode();
        }
        var league = await ManagedAsync(manager, leagueId);
        await StartAsync(manager, leagueId, [TeamOf(league, players[0].PlayerId), TeamOf(league, players[2].PlayerId)]);
        var gameId = (await LadderOfAsync(manager, leagueId)).Divisions.Single().Games.Single().Id;

        (await DefaultTimesAsync(players[0], Default(16, "18:00", "22:00"))).EnsureSuccessStatusCode();
        (await DefaultTimesAsync(players[3], Default(16, "17:00", "21:30"))).EnsureSuccessStatusCode();
        (await SetDaysAsync(players[0], leagueId, [Pick(16), Pick(23)])).EnsureSuccessStatusCode();
        (await SetDaysAsync(players[1], leagueId, [PickWindow(16, "19:00", "23:00")])).EnsureSuccessStatusCode();
        (await SetDaysAsync(players[2], leagueId, [Pick(16), Pick(23)])).EnsureSuccessStatusCode();
        (await SetDaysAsync(players[3], leagueId, [Pick(16), Pick(23)])).EnsureSuccessStatusCode();

        // 16 July for all four from 19:00 to 21:30; Bob didn't pick the 23rd.
        Assert.Equal([Shared(16, At(19), At(21, 30))], (await GameAsync(players[2].Client, gameId)).Availability!.Shared);
    }

    [Fact]
    public async Task A_Foursomes_Game_shares_the_time_all_four_are_free()
    {
        var (manager, leagueId, players, teams) = await FoursomesAsync(Eight[..4]);
        await StartAsync(manager, leagueId, teams, divisions: [4]);
        var game = PairedGame((await LadderOfAsync(manager, leagueId)).Divisions.Single(), teams, 0, 1);
        (await DefaultTimesAsync(players[1], Default(21, "10:00", "16:00"), Default(15, "08:00", "10:00"))).EnsureSuccessStatusCode();
        (await SetDaysAsync(players[0], leagueId, [Pick(21), Pick(15, "AnyTime")])).EnsureSuccessStatusCode();
        (await SetDaysAsync(players[1], leagueId, [Pick(21), Pick(15)])).EnsureSuccessStatusCode();
        (await SetDaysAsync(players[2], leagueId, [PickWindow(21, "14:00", "18:00"), PickWindow(15, "09:00", "11:00")])).EnsureSuccessStatusCode();
        (await SetDaysAsync(players[3], leagueId, [PickWindow(15, "10:00", "12:00"), PickWindow(21, "13:00", "17:00")])).EnsureSuccessStatusCode();

        // 15 July: any time, 08–10, 09–11 and 10–12 only touch at 10:00. 21 July: 14:00 to 16:00.
        Assert.Equal([Shared(21, At(14), At(16))], (await GameAsync(players[0].Client, game.Id)).Availability!.Shared);
    }

    [Fact]
    public async Task Default_times_are_their_holders_alone_and_a_window_must_make_sense()
    {
        var game = await SinglesAsync(OneSetOf6);

        Assert.Equal(HttpStatusCode.NotFound, (await game.Una.Client.GetAsync($"/players/{game.Vic.PlayerId}/default-times")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await DefaultTimesAsync((game.Una.Client, game.Vic.PlayerId), Default(15))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await DefaultTimesAsync((game.Una.Client, Guid.NewGuid()), Default(15))).StatusCode);

        async Task<string> DefaultsRefusedAsync(params object[] days) => Assert.Single((await ErrorsAsync(await DefaultTimesAsync(game.Una, days)))["days"]);
        Assert.Equal("Give a window both a from and a to time, or neither for any time.", await DefaultsRefusedAsync(Default(15, "18:00")));
        Assert.Equal("A window ends after it starts, on the same day.", await DefaultsRefusedAsync(Default(15, "22:00", "18:00")));
        Assert.Equal("Give times in whole minutes, like 18:30.", await DefaultsRefusedAsync(Default(15, "18:00:30", "20:00")));
        Assert.Equal("Give each day of the week once.", await DefaultsRefusedAsync(Default(15), Default(22, "18:00", "20:00")));
        Assert.Equal("Pick a day of the week, Monday to Sunday.", await DefaultsRefusedAsync(new { weekday = 0 }));

        async Task<string> DaysRefusedAsync(params object[] days) => Assert.Single((await ErrorsAsync(await SetDaysAsync(game.Una, game.LeagueId, days)))["days"]);
        Assert.Equal("Only a window has times.", await DaysRefusedAsync(Pick(15, "Default", "18:00", "20:00")));
        Assert.Equal("Give a window both a from and a to time.", await DaysRefusedAsync(Pick(15, "Window", "18:00")));
        Assert.Equal("A window ends after it starts, on the same day.", await DaysRefusedAsync(PickWindow(15, "20:00", "18:00")));
        Assert.Equal("Set each day once.", await DaysRefusedAsync(Pick(15), Pick(15, "AnyTime")));
        Assert.Empty((await DefaultTimesOfAsync(game.Una)).Days);
        Assert.Empty((await FreeDaysOfAsync(game.Una, game.LeagueId)).Days);
    }

    [Fact]
    public async Task An_agreed_Date_takes_a_start_time_that_the_Game_the_ladder_and_Home_show()
    {
        var game = await SinglesAsync(OneSetOf6);

        (await ArrangeAsync(game.Una, game.GameId, Day(7, 20), startTime: "18:30")).EnsureSuccessStatusCode();
        var seen = await GameAsync(game.Vic.Client, game.GameId);
        Assert.Equal((On(7, 20), At(18, 30)), (seen.Date, seen.StartTime));
        Assert.Equal(At(18, 30), (await LadderOfAsync(game.Manager, game.LeagueId)).Divisions.Single().Games.Single().StartTime);
        var home = (await game.Vic.Client.GetFromJsonAsync<GetPlayerGamesResponse>($"/players/{game.Vic.PlayerId}/games"))!;
        Assert.Equal(At(18, 30), home.Leagues.Single().Games.Single().StartTime);

        // A Date needs a start time, and the one before stands; clearing the Date clears both.
        Assert.Equal(["Give a start time with the date."], (await ErrorsAsync(await ArrangeAsync(game.Vic, game.GameId, Day(7, 21), noTime: true)))["startTime"]);
        Assert.Equal((On(7, 20), At(18, 30)), ((await GameAsync(game.Una.Client, game.GameId)).Date, (await GameAsync(game.Una.Client, game.GameId)).StartTime));
        (await ArrangeAsync(game.Vic, game.GameId, Day(7, 21), startTime: "19:00")).EnsureSuccessStatusCode();
        var moved = await GameAsync(game.Una.Client, game.GameId);
        Assert.Equal((On(7, 21), At(19)), (moved.Date, moved.StartTime));
        (await ArrangeAsync(game.Vic, game.GameId, null)).EnsureSuccessStatusCode();
        var cleared = await GameAsync(game.Una.Client, game.GameId);
        Assert.Equal(((DateOnly?)null, (TimeOnly?)null), (cleared.Date, cleared.StartTime));

        // A time needs a day, in whole minutes.
        Assert.Equal(["Pick the day as well as the time."], (await ErrorsAsync(await ArrangeAsync(game.Una, game.GameId, null, startTime: "18:30")))["startTime"]);
        Assert.Equal(["Give times in whole minutes, like 18:30."], (await ErrorsAsync(await ArrangeAsync(game.Una, game.GameId, Day(7, 20), startTime: "18:30:15")))["startTime"]);
    }

    [Fact]
    public async Task Deleting_an_account_deletes_its_default_times_and_days()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await DefaultTimesAsync(game.Una, Default(20, "18:00", "22:00"))).EnsureSuccessStatusCode();
        (await SetDaysAsync(game.Una, game.LeagueId, [Pick(20)])).EnsureSuccessStatusCode();
        (await SetDaysAsync(game.Vic, game.LeagueId, [Pick(20)])).EnsureSuccessStatusCode();
        Assert.Equal([Shared(20, At(18), At(22))], (await GameAsync(game.Vic.Client, game.GameId)).Availability!.Shared);

        Assert.Equal(HttpStatusCode.NoContent, (await DeleteUserAsync(await UserIdAsync(game.Una.Client))).StatusCode);

        var availability = (await GameAsync(game.Vic.Client, game.GameId)).Availability!;
        Assert.Empty(availability.Shared);
        Assert.Equal([Player.FormerPlayerName], availability.NotGiven);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        Assert.False(await db.DefaultTimes.AnyAsync(t => t.PlayerId == game.Una.PlayerId));
    }
}
