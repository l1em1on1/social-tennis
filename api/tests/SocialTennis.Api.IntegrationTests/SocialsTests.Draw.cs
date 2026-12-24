using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A week's draw: made by its manager from the week's places, changed by swaps, left with a gap
/// when someone leaves, saying when the courts have changed under it, and seen by members. A draw is shown as in
/// <c>SocialRoundsTests</c>: each name is its first letter, "AD-BC | EH-FG" is A and D against B and C on court 1, and
/// "." is an empty place. The names are letters, and each is stronger than the next, so the list's order is the
/// strength order and the rounds are those of the unit tests.
/// </summary>
public partial class SocialsTests
{
    private static Task<HttpResponseMessage> MakeDrawAsync(HttpClient client, Guid socialId, DateOnly date) =>
        client.PutAsync($"/socials/{socialId}/sessions/{Iso(date)}/draw", null);

    private static async Task MadeDrawAsync(HttpClient client, Guid socialId, DateOnly date) =>
        Assert.Equal(HttpStatusCode.NoContent, (await MakeDrawAsync(client, socialId, date)).StatusCode);

    private static Task<HttpResponseMessage> RemoveDrawAsync(HttpClient client, Guid socialId, DateOnly date) =>
        client.DeleteAsync($"/socials/{socialId}/sessions/{Iso(date)}/draw");

    private static Task<HttpResponseMessage> SwapAsync(HttpClient client, Guid socialId, DateOnly date, int round, int first, int second) =>
        client.PostAsJsonAsync($"/socials/{socialId}/sessions/{Iso(date)}/draw/rounds/{round}/swaps", new { first, second });

    private static Task<HttpResponseMessage> GivePlaceAsync(HttpClient client, Guid socialId, DateOnly date, int place, Guid entryId) =>
        client.PutAsJsonAsync($"/socials/{socialId}/sessions/{Iso(date)}/draw/places/{place}", new { entryId });

    private static async Task<SocialSessionDraw> DrawAsync(HttpClient client, Guid socialId, DateOnly date) =>
        (await SessionAsync(client, socialId, date)).Draw ?? throw new InvalidOperationException("No draw.");

    private static string Initial(SocialGamePlace place) => place.Empty ? "." : place.Name![..1];

    private static string Show(SocialDrawRound round) =>
        string.Join(" | ", round.Games.Select(g => string.Concat(g.Side1.Select(Initial)) + "-" + string.Concat(g.Side2.Select(Initial))));

    private static async Task<List<string>> RoundsAsync(HttpClient client, Guid socialId, DateOnly date) =>
        [.. (await DrawAsync(client, socialId, date)).Rounds.Select(Show)];

    /// <summary>A Social with these settings changed, its manager, and a member for each letter, In on today's week in turn.</summary>
    private async Task<(Guid ClubId, HttpClient Manager, Guid SocialId, Dictionary<char, Person> People)> DrawingAsync(
        string letters, string ticks = "", params (string Key, object? Value)[] settings)
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId, With(Settings(), settings));
        var people = await LettersInAsync(manager, clubId, created.Id, letters, ticks);
        return (clubId, manager, created.Id, people);
    }

    /// <summary>
    /// A member for each letter, each named by it, each weaker than the one before by the Rating worked out from
    /// results, which the Club uses, In on today's week in turn. Each is stronger than any Level's start, so anyone
    /// else on the list is weaker than them all.
    /// </summary>
    private async Task<Dictionary<char, Person>> LettersInAsync(HttpClient manager, Guid clubId, Guid socialId, string letters, string ticks = "")
    {
        await SwitchedAsync(manager, clubId, true);
        var people = new Dictionary<char, Person>();
        for (var i = 0; i < letters.Length; i++)
        {
            var person = await MemberAsync(manager, clubId, letters[i].ToString());
            await factory.WorkedOutAsync(clubId, person.PlayerId, 3_000 - i);
            await RepliedAsync(person, socialId, Today, "In", singles: ticks.Contains(letters[i], StringComparison.Ordinal));
            people[letters[i]] = person;
        }

        return people;
    }

    private static async Task<Guid> EntryOfAsync(HttpClient client, Guid socialId, DateOnly date, string name)
    {
        var list = await ListAsync(client, socialId, date);
        return list.Playing.Concat(list.Waiting).Concat(list.Maybes).Single(e => e.Name == name).Id;
    }

    private static readonly string[] FullRedrawOfTwelve =
    [
        "AD-BC | EH-FG | IL-JK",
        "AK-DH | BJ-EG | CL-FI",
        "AI-EF | BK-CJ | DL-GH",
        "AJ-CG | BL-FH | DK-EI",
        "BH-CE | AL-DI | FK-GJ",
        "AH-BG | CI-DJ | EK-FL",
    ];

    [Fact]
    public async Task A_Social_manager_makes_the_draw_from_the_weeks_places_and_everyone_who_sees_the_week_sees_it()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var created = await CreatedAsync(sam.Client, clubId);
        // Eleven members, then a guest, Lou, twelfth, then Max, waiting.
        var people = await LettersInAsync(manager, clubId, created.Id, "ABCDEFGHIJK");
        (await AddGuestAsync(sam.Client, created.Id, Today, new { name = "Lou Guest" })).EnsureSuccessStatusCode();
        var max = await MemberAsync(manager, clubId, "Max");
        await RepliedAsync(max, created.Id, Today, "In");
        Assert.Null((await SessionAsync(people['A'].Client, created.Id, Today)).Draw);

        // A member can't make it; its manager can, and making it again gives the same draw.
        Assert.Equal(HttpStatusCode.Forbidden, (await MakeDrawAsync(people['A'].Client, created.Id, Today)).StatusCode);
        await MadeDrawAsync(sam.Client, created.Id, Today);
        var draw = await DrawAsync(people['A'].Client, created.Id, Today);
        await MadeDrawAsync(sam.Client, created.Id, Today);

        Assert.Equal(
            (SocialFormat.FullRedraw, (RiverStart?)null, 6, 3, 0, false),
            (draw.Format, draw.RiverStart, draw.RoundCount, draw.DoublesCourts, draw.SinglesCourts, draw.OutOfDate));
        Assert.Equal(FullRedrawOfTwelve, draw.Rounds.Select(Show));
        Assert.Equal(FullRedrawOfTwelve, await RoundsAsync(people['A'].Client, created.Id, Today));
        Assert.Equal(
            ["19:00", "19:20", "19:40", "20:00", "20:20", "20:40"],
            draw.Rounds.Select(r => r.StartTime.ToString("HH:mm", System.Globalization.CultureInfo.InvariantCulture)));
        Assert.Empty(draw.NowIn);
        Assert.Empty(draw.NowOut);
        // The guest, by name; Max is waiting, so not in it.
        var lou = draw.Rounds[0].Games[2].Side1[1];
        Assert.Equal((12, "Lou Guest", true, (Guid?)null, false), (lou.Place, lou.Name, lou.Guest, lou.PlayerId, lou.Empty));
        Assert.DoesNotContain(draw.Rounds.SelectMany(r => r.Games).SelectMany(g => g.Side1.Concat(g.Side2)), p => p.Name == "Max");

        // Each member sees their own rounds: court, start, partner and opponents.
        var a = (await YourAsync(people['A'], created.Id, Today)).Rounds;
        Assert.Equal(6, a.Count);
        Assert.Equal((1, new TimeOnly(19, 0), 1, false, "D"), (a[0].Round, a[0].StartTime, a[0].Court, a[0].Singles, a[0].Partner!.Name));
        Assert.Equal(["B", "C"], a[0].Opponents.Select(o => o.Name));
        Assert.Equal((new TimeOnly(19, 20), "K"), (a[1].StartTime, a[1].Partner!.Name));
        Assert.Equal(["D", "H"], a[1].Opponents.Select(o => o.Name));
        var i = (await YourAsync(people['I'], created.Id, Today)).Rounds[0];
        Assert.Equal((3, "Lou Guest"), (i.Court, i.Partner!.Name));
        Assert.Empty((await YourAsync(max, created.Id, Today)).Rounds);
    }

    [Fact]
    public async Task The_draw_is_made_from_an_open_week_with_a_court_to_fill_until_it_starts()
    {
        var (clubId, manager, socialId, _) = await DrawingAsync("ABC");

        // Three can't fill a court of four.
        await AssertRefusedAsync(await MakeDrawAsync(manager, socialId, Today), "too-few-to-draw");
        // Next week isn't open yet; a cancelled week is off.
        await AssertRefusedAsync(await MakeDrawAsync(manager, socialId, Week(1)), "session-not-open");
        var dee = await MemberAsync(manager, clubId, "D");
        await RepliedAsync(dee, socialId, Today, "In");
        (await CancelAsync(manager, socialId, Today)).EnsureSuccessStatusCode();
        await AssertRefusedAsync(await MakeDrawAsync(manager, socialId, Today), "session-off");
        (await UncancelAsync(manager, socialId, Today)).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, socialId, Today);

        // Once it's started, it isn't made again.
        factory.Clock.Now = London(Today, 19, 0);
        await AssertRefusedAsync(await MakeDrawAsync(manager, socialId, Today), "session-started");
        factory.Clock.Now = London(Today, 19, 30);
        (await manager.PostAsync($"/socials/{socialId}/end", null)).EnsureSuccessStatusCode();
        await AssertRefusedAsync(await MakeDrawAsync(manager, socialId, Today), "social-ended");
    }

    [Fact]
    public async Task The_manager_takes_the_draw_away_when_too_few_are_left_to_make_it_again()
    {
        // Review round 1: eight drawn on two courts, then five drop out with nobody waiting.
        var (_, manager, socialId, people) = await DrawingAsync("ABCDEFGH");
        await MadeDrawAsync(manager, socialId, Today);
        foreach (var gone in "DEFGH")
        {
            await RepliedAsync(people[gone], socialId, Today, "Out");
        }

        // Three can't be drawn, so the draw stays, five of its places empty for names to come.
        await AssertRefusedAsync(await MakeDrawAsync(manager, socialId, Today), "too-few-to-draw");
        Assert.Equal(5, (await DrawAsync(manager, socialId, Today)).Rounds[0].Games.SelectMany(g => g.Side1.Concat(g.Side2)).Count(p => p.Empty));

        // Its manager takes it away; members can't. Once it's gone, taking it again changes nothing.
        Assert.Equal(HttpStatusCode.Forbidden, (await RemoveDrawAsync(people['A'].Client, socialId, Today)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveDrawAsync(manager, socialId, Today)).StatusCode);
        var week = await SessionAsync(people['A'].Client, socialId, Today);
        Assert.Null(week.Draw);
        Assert.Empty(week.YourPlayers.Single().Rounds);
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveDrawAsync(manager, socialId, Today)).StatusCode);

        // As making it, only before the week starts.
        foreach (var back in "DEFGH")
        {
            await RepliedAsync(people[back], socialId, Today, "In");
        }

        await MadeDrawAsync(manager, socialId, Today);
        factory.Clock.Now = London(Today, 19, 0);
        await AssertRefusedAsync(await RemoveDrawAsync(manager, socialId, Today), "session-started");
        Assert.NotNull((await SessionAsync(manager, socialId, Today)).Draw);
    }

    [Fact]
    public async Task Neighbouring_courts_and_the_river_are_drawn_by_their_own_rules()
    {
        var (_, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJKL", "", ("format", "NeighbouringCourts"));

        await MadeDrawAsync(manager, socialId, Today);
        Assert.Equal(
            [
                "AD-BC | EH-FG | IL-JK",
                "AF-BD | CH-EG | IK-JL",
                "AE-BC | DI-FH | GL-JK",
                "AC-BD | EJ-FI | GK-HL",
                "AF-BE | CG-DH | IK-JL",
                "AD-BC | EJ-FG | HK-IL",
            ],
            await RoundsAsync(manager, socialId, Today));

        // The river, by level: round 1 only, best on court 1.
        (await EditWeekAsync(manager, socialId, Today, With(WeekSettings(), ("format", "UpAndDownTheRiver"), ("riverStart", "ByLevel")))).EnsureSuccessStatusCode();
        Assert.True((await DrawAsync(manager, socialId, Today)).OutOfDate);
        await MadeDrawAsync(manager, socialId, Today);
        var river = await DrawAsync(people['A'].Client, socialId, Today);
        Assert.Equal((SocialFormat.UpAndDownTheRiver, (RiverStart?)RiverStart.ByLevel, 6, false), (river.Format, river.RiverStart, river.RoundCount, river.OutOfDate));
        Assert.Equal(["AD-BC | EH-FG | IL-JK"], river.Rounds.Select(Show));

        // At random: a shuffle, and the same one each time it's made.
        (await EditWeekAsync(manager, socialId, Today, With(WeekSettings(), ("format", "UpAndDownTheRiver"), ("riverStart", "AtRandom")))).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, socialId, Today);
        var random = await RoundsAsync(manager, socialId, Today);
        await MadeDrawAsync(manager, socialId, Today);
        Assert.Equal(random, await RoundsAsync(manager, socialId, Today));
        Assert.Equal("ABCDEFGHIJKL", string.Concat(Assert.Single(random).Where(char.IsLetter).Order()));
    }

    [Fact]
    public async Task A_singles_court_goes_in_turns_to_those_who_ticked_it_and_a_week_of_singles_only_is_all_courts_of_two()
    {
        // Ten on three courts: two of doubles, and I and J, the two left over, both ticked singles; so did C and F.
        var (clubId, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJ", "CFIJ", ("singles", "Allowed"));

        await MadeDrawAsync(manager, socialId, Today);
        var draw = await DrawAsync(manager, socialId, Today);
        Assert.Equal((2, 1), (draw.DoublesCourts, draw.SinglesCourts));
        var singles = draw.Rounds.Select(r => Assert.Single(r.Games, g => g.Singles)).ToList();
        Assert.All(singles, game => Assert.Equal(3, game.Court));
        Assert.Equal(["I-J", "C-F", "F-I", "C-J", "F-J", "C-I"], singles.Select(g => Initial(g.Side1[0]) + "-" + Initial(g.Side2[0])));
        var c = (await YourAsync(people['C'], socialId, Today)).Rounds[1];
        Assert.Equal((3, true, (SocialGamePlace?)null), (c.Court, c.Singles, c.Partner));
        Assert.Equal(["F"], c.Opponents.Select(o => o.Name));

        var only = await CreatedAsync(manager, clubId, With(Settings("Singles Night"), ("singles", "Only")));
        await LettersInAsync(manager, clubId, only.Id, "ABCDEF");
        await MadeDrawAsync(manager, only.Id, Today);
        var rounds = await RoundsAsync(manager, only.Id, Today);
        Assert.Equal(["A-B | C-D | E-F", "A-C | B-D | E-F", "A-B | C-E | D-F", "A-C | B-D | E-F"], rounds.Take(4));
    }

    [Fact]
    public async Task Those_who_ticked_singles_anywhere_on_the_list_take_turns_on_it_and_the_two_left_over_play_doubles()
    {
        // Ten on three courts: B and E ticked; I and J, the two left over, didn't.
        var (_, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJ", "BE", ("singles", "Allowed"));

        await MadeDrawAsync(manager, socialId, Today);
        var draw = await DrawAsync(manager, socialId, Today);
        Assert.Equal((2, 1), (draw.DoublesCourts, draw.SinglesCourts));
        var singles = draw.Rounds.Select(r => Assert.Single(r.Games, g => g.Singles)).ToList();
        Assert.All(singles, game => Assert.Equal((3, "B-E"), (game.Court, Initial(game.Side1[0]) + "-" + Initial(game.Side2[0]))));
        foreach (var last in "IJ")
        {
            var rounds = (await YourAsync(people[last], socialId, Today)).Rounds;
            Assert.Equal(6, rounds.Count);
            Assert.All(rounds, round => Assert.Equal((false, 2), (round.Singles, round.Opponents.Count)));
        }
    }

    [Fact]
    public async Task On_the_night_the_managers_changes_to_the_list_reach_the_draw()
    {
        // Eight drawn on two courts, and I waiting.
        var (_, manager, socialId, _) = await DrawingAsync("ABCDEFGHI");
        await MadeDrawAsync(manager, socialId, Today);

        // Under way: C can't stay, so the manager takes them off, and gives I their place in every round. A guest who
        // turns up late waits, D's place is empty when D goes, and the manager gives it to the guest.
        factory.Clock.Now = London(Today, 19, 30);
        Assert.Equal(HttpStatusCode.NoContent, (await TakeOffAsync(manager, socialId, Today, await EntryOfAsync(manager, socialId, Today, "C"))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await GivePlaceAsync(manager, socialId, Today, 3, await EntryOfAsync(manager, socialId, Today, "I"))).StatusCode);
        var rounds = await RoundsAsync(manager, socialId, Today);
        Assert.All(rounds, round => Assert.Equal("ABDEFGHI", string.Concat(round.Where(char.IsLetter).Order())));
        Assert.Equal(HttpStatusCode.Created, (await AddGuestAsync(manager, socialId, Today, new { name = "Lou Guest" })).StatusCode);
        Assert.Equal(rounds, await RoundsAsync(manager, socialId, Today));
        Assert.Equal(HttpStatusCode.NoContent, (await TakeOffAsync(manager, socialId, Today, await EntryOfAsync(manager, socialId, Today, "D"))).StatusCode);
        Assert.All(await RoundsAsync(manager, socialId, Today), round => Assert.Equal("ABEFGHI", string.Concat(round.Where(char.IsLetter).Order())));
        Assert.Equal(HttpStatusCode.NoContent, (await GivePlaceAsync(manager, socialId, Today, 4, await EntryOfAsync(manager, socialId, Today, "Lou Guest"))).StatusCode);
        Assert.All(await RoundsAsync(manager, socialId, Today), round => Assert.Equal("ABEFGHIL", string.Concat(round.Where(char.IsLetter).Order())));
    }

    [Fact]
    public async Task Making_the_draw_again_keeps_the_lists_order_and_the_managers_moves_and_loses_only_the_swaps()
    {
        var (_, manager, socialId, _) = await DrawingAsync("ABCDEFGHIJKLMN");
        await MadeDrawAsync(manager, socialId, Today);

        // A and B swap in round 2; M, waiting, takes L's place in every round.
        Assert.Equal(HttpStatusCode.NoContent, (await SwapAsync(manager, socialId, Today, 2, 1, 2)).StatusCode);
        var m = await EntryOfAsync(manager, socialId, Today, "M");
        Assert.Equal(HttpStatusCode.NoContent, (await GivePlaceAsync(manager, socialId, Today, 12, m)).StatusCode);
        var swapped = await RoundsAsync(manager, socialId, Today);
        Assert.Equal(["AD-BC | EH-FG | IM-JK", "BK-DH | AJ-EG | CM-FI"], swapped.Take(2));

        // Made again: M stays in, where the list now has them, and round 2's swap is gone.
        await MadeDrawAsync(manager, socialId, Today);
        Assert.Equal(["AD-BC | EH-FG | IM-JK", "AK-DH | BJ-EG | CM-FI"], (await RoundsAsync(manager, socialId, Today)).Take(2));
    }

    [Fact]
    public async Task The_manager_swaps_any_two_places_in_one_round_on_any_court_until_the_week_ends()
    {
        var (_, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJKL");
        await AssertRefusedAsync(await SwapAsync(manager, socialId, Today, 1, 1, 2), "no-draw");
        await MadeDrawAsync(manager, socialId, Today);

        Assert.Equal(HttpStatusCode.NoContent, (await SwapAsync(manager, socialId, Today, 2, 1, 2)).StatusCode);
        Assert.Equal(
            [FullRedrawOfTwelve[0], "BK-DH | AJ-EG | CL-FI", .. FullRedrawOfTwelve[2..]],
            await RoundsAsync(manager, socialId, Today));

        // Two places, both in the draw, in a round it has.
        Assert.Equal(["second"], await ErrorKeysAsync(await SwapAsync(manager, socialId, Today, 2, 3, 3)));
        Assert.Equal(["first"], await ErrorKeysAsync(await SwapAsync(manager, socialId, Today, 2, 0, 3)));
        Assert.Equal(["second"], await ErrorKeysAsync(await SwapAsync(manager, socialId, Today, 2, 3, 13)));
        Assert.Equal(HttpStatusCode.NotFound, (await SwapAsync(manager, socialId, Today, 7, 1, 2)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await SwapAsync(people['A'].Client, socialId, Today, 2, 1, 2)).StatusCode);

        // On the night too, as long as it lasts.
        factory.Clock.Now = London(Today, 19, 30);
        Assert.Equal(HttpStatusCode.NoContent, (await SwapAsync(manager, socialId, Today, 2, 1, 2)).StatusCode);
        Assert.Equal(FullRedrawOfTwelve, await RoundsAsync(manager, socialId, Today));
        factory.Clock.Now = London(Today, 21, 0);
        await AssertRefusedAsync(await SwapAsync(manager, socialId, Today, 2, 1, 2), "session-ended");
    }

    [Fact]
    public async Task The_manager_gives_someone_waiting_a_place_for_every_round_and_the_list_shows_the_swap()
    {
        var (clubId, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJKLMN");
        await MadeDrawAsync(manager, socialId, Today);
        var m = await EntryOfAsync(manager, socialId, Today, "M");

        Assert.Equal(HttpStatusCode.NoContent, (await GivePlaceAsync(manager, socialId, Today, 12, m)).StatusCode);

        Assert.Equal(
            [.. FullRedrawOfTwelve.Select(r => r.Replace('L', 'M'))],
            await RoundsAsync(manager, socialId, Today));
        // L has M's spot on the list: first waiting.
        var list = await ListAsync(manager, socialId, Today);
        Assert.Equal("M", list.Playing[^1].Name);
        Assert.Equal(["L", "N"], list.Waiting.Select(e => e.Name));

        // Only someone waiting: not someone with a place, nor a Maybe, nor a name not on the list.
        var ola = await MemberAsync(manager, clubId, "Ola");
        await RepliedAsync(ola, socialId, Today, "Maybe");
        await AssertRefusedAsync(await GivePlaceAsync(manager, socialId, Today, 12, await EntryOfAsync(manager, socialId, Today, "B")), "not-waiting");
        await AssertRefusedAsync(await GivePlaceAsync(manager, socialId, Today, 12, await EntryOfAsync(manager, socialId, Today, "Ola")), "not-waiting");
        await AssertRefusedAsync(await GivePlaceAsync(manager, socialId, Today, 12, Guid.NewGuid()), "not-waiting");
        Assert.Equal(HttpStatusCode.NotFound, (await GivePlaceAsync(manager, socialId, Today, 13, m)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await GivePlaceAsync(people['A'].Client, socialId, Today, 12, m)).StatusCode);

        // On the night, too: the list is the draw's to change once the week has started.
        factory.Clock.Now = London(Today, 19, 30);
        var n = await EntryOfAsync(manager, socialId, Today, "N");
        Assert.Equal(HttpStatusCode.NoContent, (await GivePlaceAsync(manager, socialId, Today, 1, n)).StatusCode);
        Assert.StartsWith("ND-BC", (await RoundsAsync(manager, socialId, Today))[0], StringComparison.Ordinal);
    }

    [Fact]
    public async Task Someone_leaving_after_the_draw_leaves_their_place_empty_until_a_manager_gives_it_to_someone()
    {
        var (clubId, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJKLMN");
        await MadeDrawAsync(manager, socialId, Today);

        // C drops out and the manager takes D off. M and N wait, and Ola replies In: none of them takes a place.
        await RepliedAsync(people['C'], socialId, Today, "Out");
        Assert.Equal(HttpStatusCode.NoContent, (await TakeOffAsync(manager, socialId, Today, await EntryOfAsync(manager, socialId, Today, "D"))).StatusCode);
        var ola = await MemberAsync(manager, clubId, "Ola");
        await RepliedAsync(ola, socialId, Today, "In");
        var draw = await DrawAsync(manager, socialId, Today);
        Assert.Equal([.. FullRedrawOfTwelve.Select(r => r.Replace('C', '.').Replace('D', '.'))], draw.Rounds.Select(Show));
        var empty = draw.Places.Single(p => p.Place == 3);
        Assert.Equal((true, (Guid?)null, (string?)null), (empty.Empty, empty.EntryId, empty.Name));
        Assert.Empty((await YourAsync(people['M'], socialId, Today)).Rounds);
        // It isn't out of date: the places are kept for a manager to fill.
        Assert.False(draw.OutOfDate);

        // The manager gives C's place to N, not the first waiting, who moves up the list to those playing.
        Assert.Equal(HttpStatusCode.NoContent, (await GivePlaceAsync(manager, socialId, Today, 3, await EntryOfAsync(manager, socialId, Today, "N"))).StatusCode);
        Assert.Equal([.. FullRedrawOfTwelve.Select(r => r.Replace('C', 'N').Replace('D', '.'))], await RoundsAsync(manager, socialId, Today));
        Assert.Equal("ABEFGHIJKLNMO", string.Concat((await InsAsync(manager, socialId, Today)).Select(e => e.Name[0])));

        // M moved above N, last of those placed, takes N's place, as a swap does. D's stays empty.
        var order = (await InsAsync(manager, socialId, Today)).Select(e => e.Id).ToList();
        (order[^2], order[^3]) = (order[^3], order[^2]);
        Assert.Equal(HttpStatusCode.NoContent, (await ReorderAsync(manager, socialId, Today, order)).StatusCode);
        Assert.Equal([.. FullRedrawOfTwelve.Select(r => r.Replace('C', 'M').Replace('D', '.'))], await RoundsAsync(manager, socialId, Today));

        // Made again, the draw fills up from the list.
        await MadeDrawAsync(manager, socialId, Today);
        Assert.Equal("ABEFGHIJKLMN", string.Concat((await DrawAsync(manager, socialId, Today)).Places.Select(Initial).Order()));
    }

    [Fact]
    public async Task Courts_changing_after_the_draw_say_whos_now_in_or_out_and_a_new_draw_keeps_the_lists_order()
    {
        var (_, manager, socialId, _) = await DrawingAsync("ABCDEFGHIJKLMN");
        await MadeDrawAsync(manager, socialId, Today);

        // Down to two courts: I to L would wait now. The draw stays as it was until it's made again.
        (await EditWeekAsync(manager, socialId, Today, With(WeekSettings(), ("courts", 2)))).EnsureSuccessStatusCode();
        var draw = await DrawAsync(manager, socialId, Today);
        Assert.Equal((true, 3), (draw.OutOfDate, draw.DoublesCourts));
        Assert.Empty(draw.NowIn);
        Assert.Equal(["I", "J", "K", "L"], draw.NowOut.Select(e => e.Name));
        Assert.Equal(FullRedrawOfTwelve, draw.Rounds.Select(Show));

        await MadeDrawAsync(manager, socialId, Today);
        draw = await DrawAsync(manager, socialId, Today);
        Assert.Equal((false, 2), (draw.OutOfDate, draw.DoublesCourts));
        Assert.Equal("AD-BC | EH-FG", Show(draw.Rounds[0]));

        // Up to four: the list places twelve again, so I to L are now in.
        (await EditWeekAsync(manager, socialId, Today, With(WeekSettings(), ("courts", 4)))).EnsureSuccessStatusCode();
        draw = await DrawAsync(manager, socialId, Today);
        Assert.True(draw.OutOfDate);
        Assert.Equal(["I", "J", "K", "L"], draw.NowIn.Select(e => e.Name));
        Assert.Empty(draw.NowOut);
    }

    [Fact]
    public async Task Two_managers_making_the_draw_at_once_make_one()
    {
        var (clubId, manager, socialId, _) = await DrawingAsync("ABCDEFGHIJKL");
        var other = await factory.CreateManagerClientAsync(clubId);

        await Task.WhenAll(MadeDrawAsync(manager, socialId, Today), MadeDrawAsync(other, socialId, Today));

        Assert.Equal(FullRedrawOfTwelve, await RoundsAsync(manager, socialId, Today));
    }

    [Fact]
    public async Task Those_who_drop_out_as_the_draw_is_made_again_arent_in_it_whichever_comes_first()
    {
        // M, N, O and P wait.
        var (_, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJKLMNOP");
        await MadeDrawAsync(manager, socialId, Today);

        await Task.WhenAll([
            MadeDrawAsync(manager, socialId, Today),
            .. "ABCD".Select(letter => RepliedAsync(people[letter], socialId, Today, "Out")),
            MadeDrawAsync(manager, socialId, Today),
        ]);

        // Whoever left after the last one was made has left a gap; nobody who left is in it, and one made now is full.
        Assert.DoesNotContain((await DrawAsync(manager, socialId, Today)).Places.Select(Initial), name => "ABCD".Contains(name, StringComparison.Ordinal));
        await MadeDrawAsync(manager, socialId, Today);
        var draw = await DrawAsync(manager, socialId, Today);
        Assert.Equal("EFGHIJKLMNOP", string.Concat(draw.Places.Select(Initial).Order()));
        Assert.False(draw.OutOfDate);
    }
}
