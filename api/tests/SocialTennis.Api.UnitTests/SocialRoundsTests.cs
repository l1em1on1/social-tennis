using System.Diagnostics;
using System.Globalization;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

/// <summary>
/// A week's rounds from its places (#16, ADR-0038). Each name is a letter, A the top of the list: "AD-BC | EH-FG" is A
/// and D against B and C on court 1, and E and H against F and G on court 2. In <see cref="Ranked"/> lists A is also
/// the strongest, B the next, and so on.
/// </summary>
public class SocialRoundsTests
{
    private static string Letter(int place) => ((char)('A' + place - 1)).ToString();

    private static string Show(DrawnRound round) =>
        string.Join(" | ", round.Games.Select(g => string.Concat(g.Side1.Select(Letter)) + "-" + string.Concat(g.Side2.Select(Letter))));

    private static List<string> Show(IReadOnlyList<DrawnRound> rounds) => [.. rounds.Select(Show)];

    /// <summary>So many names, the strongest first by Rating, ticking singles where their letter is in <paramref name="ticks"/>.</summary>
    private static List<DrawEntrant> Ranked(int count, string ticks = "") =>
        [.. Enumerable.Range(0, count).Select(i => new DrawEntrant(count - i, null, ticks.Contains(Letter(i + 1), StringComparison.Ordinal)))];

    /// <summary>So many names with the same Rating (1) and no Level: as strong as each other.</summary>
    private static List<DrawEntrant> AllEqual(int count, string ticks = "") =>
        [.. Enumerable.Range(0, count).Select(i => new DrawEntrant(1, null, ticks.Contains(Letter(i + 1), StringComparison.Ordinal)))];

    private static DrawShape Shape(SocialFormat format, int rounds, int doubles, int singles = 0, RiverStart? river = null, int seed = 7) =>
        new(format, format == SocialFormat.UpAndDownTheRiver ? river ?? RiverStart.ByLevel : null, rounds, doubles, singles, seed);

    private static IEnumerable<(int A, int B)> Pairs(IReadOnlyList<int> side) =>
        side.Count == 2 ? [(Math.Min(side[0], side[1]), Math.Max(side[0], side[1]))] : [];

    private static int RepeatedPartners(IReadOnlyList<DrawnRound> rounds) =>
        rounds.SelectMany(r => r.Games).SelectMany(g => Pairs(g.Side1).Concat(Pairs(g.Side2))).GroupBy(p => p).Sum(g => g.Count() - 1);

    [Theory]
    [InlineData(SocialFormat.FullRedraw)]
    [InlineData(SocialFormat.NeighbouringCourts)]
    [InlineData(SocialFormat.UpAndDownTheRiver)]
    public void Round_1_is_by_level_best_on_court_1_the_best_and_the_weakest_against_the_two_in_the_middle(SocialFormat format)
    {
        var rounds = SocialRounds.Draw(Ranked(12), Shape(format, 6, 3));

        Assert.Equal("AD-BC | EH-FG | IL-JK", Show(rounds[0]));
    }

    [Fact]
    public void Strength_is_Rating_then_Level_with_5_the_strongest_then_the_list()
    {
        // D has the highest Rating; B, E and F the highest Level, in list order; then H, A, G; C has no Level.
        List<DrawEntrant> list =
        [
            new(1, 2, false), new(1, 5, false), new(1, null, false), new(2, 1, false),
            new(1, 5, false), new(1, 5, false), new(1, 1, false), new(1, 3, false),
        ];

        var rounds = SocialRounds.Draw(list, Shape(SocialFormat.NeighbouringCourts, 1, 2));

        Assert.Equal("DF-BE | HC-AG", Show(rounds[0]));
    }

    [Fact]
    public void Four_on_one_court_keep_their_games_even_and_change_partners_as_far_as_that_allows()
    {
        // A and B against C and D is never even: the two strongest together. So partners go back and forth.
        var rounds = SocialRounds.Draw(Ranked(4), Shape(SocialFormat.FullRedraw, 6, 1));

        Assert.Equal(["AD-BC", "AC-BD", "AD-BC", "AC-BD", "AD-BC", "AC-BD"], Show(rounds));
    }

    [Fact]
    public void Four_as_strong_as_each_other_partner_each_other_once_each()
    {
        var rounds = SocialRounds.Draw(AllEqual(4), Shape(SocialFormat.FullRedraw, 3, 1));

        Assert.Equal(["AD-BC", "AC-BD", "AB-CD"], Show(rounds));
    }

    [Fact]
    public void With_every_Rating_equal_at_1_round_1_goes_by_the_list()
    {
        var rounds = SocialRounds.Draw(AllEqual(8), Shape(SocialFormat.NeighbouringCourts, 1, 2));

        Assert.Equal("AD-BC | EH-FG", Show(rounds[0]));
    }

    [Fact]
    public void A_full_redraw_mixes_every_round_with_every_game_even()
    {
        var rounds = SocialRounds.Draw(Ranked(12), Shape(SocialFormat.FullRedraw, 6, 3));

        Assert.Equal(
            [
                "AD-BC | EH-FG | IL-JK",
                "AK-DH | BJ-EG | CL-FI",
                "AI-EF | BK-CJ | DL-GH",
                "AJ-CG | BL-FH | DK-EI",
                "BH-CE | AL-DI | FK-GJ",
                "AH-BG | CI-DJ | EK-FL",
            ],
            Show(rounds));
        Assert.Equal(0, RepeatedPartners(rounds));
        Assert.All(rounds.SelectMany(r => r.Games), game => Assert.True(
            Math.Abs(game.Side1.Sum() - game.Side2.Sum()) <= 2, $"{string.Concat(game.Side1.Select(Letter))} against {string.Concat(game.Side2.Select(Letter))} isn't even."));
    }

    [Fact]
    public void Neighbouring_courts_keep_names_near_their_level_and_shift_them_between_neighbouring_courts()
    {
        // #16's worked example: 12 players, A the best, on 3 courts.
        var rounds = SocialRounds.Draw(Ranked(12), Shape(SocialFormat.NeighbouringCourts, 6, 3));

        Assert.Equal(
            [
                "AD-BC | EH-FG | IL-JK",
                "AF-BD | CH-EG | IK-JL",
                "AE-BC | DI-FH | GL-JK",
                "AC-BD | EJ-FI | GK-HL",
                "AF-BE | CG-DH | IK-JL",
                "AD-BC | EJ-FG | HK-IL",
            ],
            Show(rounds));
        // Each round, some move to a neighbouring court.
        var courts = rounds.Select(r => r.Games.Select(g => string.Concat(g.Side1.Concat(g.Side2).Order().Select(Letter))).ToList()).ToList();
        Assert.All(Enumerable.Range(1, 5), r => Assert.NotEqual(courts[r - 1], courts[r]));
        foreach (var game in rounds.SelectMany(r => r.Games))
        {
            var places = game.Side1.Concat(game.Side2).ToList();
            Assert.True(places.Max() - places.Min() <= 5, $"{string.Concat(places.Select(Letter))} are too far apart.");
        }
    }

    /// <summary>A club's usual list: every Rating 1, and Levels set. A to D are 5, E to H 4, I to L 3.</summary>
    private static List<DrawEntrant> ByLevels(string levels) => [.. levels.Select(c => new DrawEntrant(1, c - '0', false))];

    [Theory]
    [InlineData(SocialFormat.FullRedraw, new[]
    {
        "AD-BC | EH-FG | IL-JK",
        "BH-CE | AI-DL | FJ-GK",
        "AJ-FH | BL-DK | CI-EG",
        "CF-DI | BK-GH | AL-EJ",
        "BF-CL | AH-GI | DJ-EK",
        "AE-CK | DH-GL | BJ-FI",
    })]
    [InlineData(SocialFormat.NeighbouringCourts, new[]
    {
        "AD-BC | EH-FG | IL-JK",
        "AH-DE | BF-CG | IK-JL",
        "AC-BH | DJ-EF | GI-KL",
        "AB-DF | CI-EG | HJ-KL",
        "BD-CE | AF-GL | HK-IJ",
        "AG-CD | BE-HL | FJ-IK",
    })]
    [InlineData(SocialFormat.UpAndDownTheRiver, new[] { "AD-BC | EH-FG | IL-JK" })]
    public void With_Levels_set_and_every_Rating_1_names_of_a_Level_are_as_strong_as_each_other(SocialFormat format, string[] expected)
    {
        var list = ByLevels("555544443333");

        var rounds = SocialRounds.Draw(list, Shape(format, 6, 3));

        Assert.Equal(expected, Show(rounds));
        int Step(int place) => 5 - list[place - 1].Level!.Value;
        foreach (var game in rounds.SelectMany(r => r.Games))
        {
            var levels = game.Side1.Concat(game.Side2).Select(p => list[p - 1].Level!.Value).ToList();
            // Even: the sides' steps, added up, no more than two apart.
            Assert.True(Math.Abs(game.Side1.Sum(Step) - game.Side2.Sum(Step)) <= 2, $"Levels {string.Concat(levels)} aren't even.");
            // Neighbouring courts: a 5 meets a 3 only as the weakest 5 meets the strongest 3, with two 4s between.
            if (format == SocialFormat.NeighbouringCourts && levels.Contains(5) && levels.Contains(3))
            {
                Assert.Equal([3, 4, 4, 5], levels.Order());
            }
        }
    }

    [Fact]
    public void A_singles_court_goes_in_turns_to_those_who_ticked_it()
    {
        // Ten: two doubles courts, and I and J, the two left over, ticked singles; so did C and F.
        var rounds = SocialRounds.Draw(Ranked(10, "CFIJ"), Shape(SocialFormat.FullRedraw, 6, 2, 1));

        var singles = rounds.Select(r => r.Games.Single(g => g.Side1.Count == 1)).ToList();
        Assert.All(singles, game => Assert.Equal(3, game.Court));
        Assert.Equal(["I-J", "C-F", "F-I", "C-J", "F-J", "C-I"], singles.Select(g => Letter(g.Side1[0]) + "-" + Letter(g.Side2[0])));
        // Three turns each: nobody is stuck on it, and nobody who didn't tick plays it.
        Assert.All("CFIJ", c => Assert.Equal(3, singles.Count(g => Letter(g.Side1[0]) == c.ToString() || Letter(g.Side2[0]) == c.ToString())));
    }

    [Fact]
    public void Two_who_ticked_singles_take_every_turn_when_nobody_else_did()
    {
        var rounds = SocialRounds.Draw(Ranked(6, "EF"), Shape(SocialFormat.NeighbouringCourts, 3, 1, 1));

        Assert.All(rounds, round => Assert.EndsWith(" | E-F", Show(round), StringComparison.Ordinal));
    }

    [Theory]
    [InlineData(SocialFormat.FullRedraw)]
    [InlineData(SocialFormat.NeighbouringCourts)]
    public void Those_who_ticked_singles_take_turns_on_it_wherever_they_are_on_the_list_and_the_two_left_over_play_doubles(SocialFormat format)
    {
        // Ten on three courts (the owner, 2026-12-03, #120): B, E and H ticked; I and J, the last two, didn't.
        var rounds = SocialRounds.Draw(Ranked(10, "BEH"), Shape(format, 6, 2, 1));

        var singles = rounds.Select(r => r.Games.Single(g => g.Side1.Count == 1)).ToList();
        Assert.All(singles, game => Assert.Equal(3, game.Court));
        var players = singles.SelectMany(g => g.Side1.Concat(g.Side2)).Select(Letter).ToList();
        // Two turns in three rounds each, and nobody who didn't tick plays it: I and J play doubles every round.
        Assert.Equal([("B", 4), ("E", 4), ("H", 4)], players.GroupBy(p => p).OrderBy(g => g.Key).Select(g => (g.Key, g.Count())));
    }

    [Theory]
    [InlineData(RiverStart.ByLevel)]
    [InlineData(RiverStart.AtRandom)]
    public void In_the_river_two_who_ticked_singles_have_a_court_of_their_own_outside_it(RiverStart start)
    {
        var lastTwo = SocialRounds.Draw(Ranked(6, "EF"), Shape(SocialFormat.UpAndDownTheRiver, 6, 1, 1, start));
        var upTheList = SocialRounds.Draw(Ranked(10, "CF"), Shape(SocialFormat.UpAndDownTheRiver, 6, 2, 1, start));

        // Round 1 only: scores make the rest.
        Assert.Equal("AD-BC | E-F", Show(Assert.Single(lastTwo)));
        var round = Assert.Single(upTheList);
        var singles = round.Games[^1];
        Assert.Equal((3, "C", "F"), (singles.Court, Letter(Assert.Single(singles.Side1)), Letter(Assert.Single(singles.Side2))));
        if (start == RiverStart.ByLevel)
        {
            // C and F out of it, the river is the other eight by level.
            Assert.Equal("AE-BD | GJ-HI | C-F", Show(round));
        }
    }

    [Fact]
    public void A_river_drawn_at_random_comes_back_the_same_from_its_seed()
    {
        var shape = Shape(SocialFormat.UpAndDownTheRiver, 6, 3, river: RiverStart.AtRandom, seed: 42);

        var first = SocialRounds.Draw(Ranked(12), shape);

        Assert.Equal(["GK-HJ | CL-DE | AI-BF"], Show(first));
        Assert.Equal(Show(first), Show(SocialRounds.Draw(Ranked(12), shape)));
        Assert.NotEqual(Show(first), Show(SocialRounds.Draw(Ranked(12), shape with { Seed = 43 })));
    }

    [Theory]
    // Even first: A can't play D, three places down, so A plays B and C in turn; so do E and F, the other end.
    [InlineData(SocialFormat.FullRedraw, new[] { "A-B | C-D | E-F", "A-C | B-D | E-F", "A-B | C-E | D-F", "A-C | B-D | E-F" })]
    [InlineData(SocialFormat.NeighbouringCourts, new[] { "A-B | C-D | E-F", "A-C | B-D | E-F", "A-B | C-E | D-F", "A-C | B-D | E-F" })]
    [InlineData(SocialFormat.UpAndDownTheRiver, new[] { "A-B | C-D | E-F" })]
    public void A_week_of_singles_only_is_all_courts_of_two_by_the_formats_rule(SocialFormat format, string[] expected)
    {
        var rounds = SocialRounds.Draw(Ranked(6), Shape(format, 4, 0, 3));

        Assert.Equal(expected, Show(rounds));
    }

    public static TheoryData<SocialFormat, RiverStart?, int, int, int, string> Weeks => new()
    {
        { SocialFormat.FullRedraw, null, 6, 3, 0, "" },
        { SocialFormat.FullRedraw, null, 6, 2, 1, "BEIJ" },
        { SocialFormat.FullRedraw, null, 6, 2, 1, "AC" },
        { SocialFormat.FullRedraw, null, 5, 0, 4, "" },
        { SocialFormat.NeighbouringCourts, null, 6, 5, 0, "" },
        { SocialFormat.NeighbouringCourts, null, 6, 4, 1, "ACQR" },
        { SocialFormat.NeighbouringCourts, null, 4, 0, 5, "" },
        { SocialFormat.UpAndDownTheRiver, RiverStart.ByLevel, 6, 3, 1, "MN" },
        { SocialFormat.UpAndDownTheRiver, RiverStart.AtRandom, 6, 4, 0, "" },
        { SocialFormat.UpAndDownTheRiver, RiverStart.AtRandom, 6, 2, 1, "BDH" },
        { SocialFormat.UpAndDownTheRiver, RiverStart.AtRandom, 6, 0, 3, "" },
    };

    [Theory]
    [MemberData(nameof(Weeks))]
    public void Everyone_placed_plays_once_a_round_and_the_same_list_gives_the_same_draw(
        SocialFormat format, RiverStart? river, int rounds, int doubles, int singles, string ticks)
    {
        var count = (doubles * 4) + (singles * 2);
        foreach (var list in new[] { Ranked(count, ticks), AllEqual(count, ticks) })
        {
            var shape = new DrawShape(format, river, rounds, doubles, singles, 11);
            var drawn = SocialRounds.Draw(list, shape);

            Assert.Equal(format == SocialFormat.UpAndDownTheRiver ? 1 : rounds, drawn.Count);
            Assert.All(drawn, round =>
            {
                Assert.Equal(Enumerable.Range(1, count), round.Games.SelectMany(g => g.Side1.Concat(g.Side2)).Order());
                Assert.Equal(Enumerable.Range(1, doubles + singles), round.Games.Select(g => g.Court));
            });
            Assert.Equal(Show(drawn), Show(SocialRounds.Draw(list, shape)));
        }
    }

    [Theory]
    [InlineData(SocialFormat.FullRedraw)]
    [InlineData(SocialFormat.NeighbouringCourts)]
    public void Names_as_strong_as_each_other_are_all_even_so_are_drawn_by_repeats_alone(SocialFormat format)
    {
        // Every Rating 1 and no Level: neighbouring courts has no levels to keep apart, so it draws as a full redraw does.
        var rounds = SocialRounds.Draw(AllEqual(12), Shape(format, 6, 3));

        Assert.Equal(
            [
                "AD-BC | EH-FG | IL-JK",
                "AC-JL | BD-EG | FH-IK",
                "AB-FK | CL-GH | DE-IJ",
                "AF-DG | BK-CJ | EI-HL",
                "AL-BE | CG-FI | DJ-HK",
                "AB-HI | CF-EJ | DK-GL",
            ],
            Show(rounds));
        // One partner twice in six rounds (A and B): each round is made in turn, without looking ahead.
        Assert.Equal(1, RepeatedPartners(rounds));
    }

    [Theory]
    [InlineData(SocialFormat.FullRedraw)]
    [InlineData(SocialFormat.NeighbouringCourts)]
    public void The_largest_week_the_settings_allow_is_drawn_in_good_time(SocialFormat format)
    {
        // 30 courts, from midnight to 23:59 in rounds of 5 minutes.
        var clock = Stopwatch.StartNew();

        var rounds = SocialRounds.Draw(Ranked(120), Shape(format, SocialDraw.RoundsOf(new TimeOnly(0, 0), new TimeOnly(23, 59), 5), 30));

        Assert.Equal(287, rounds.Count);
        // About 6 seconds for a full redraw here, under a second for neighbouring courts.
        Assert.True(clock.Elapsed < TimeSpan.FromSeconds(30), $"It took {clock.Elapsed}.");
    }

    [Theory]
    [InlineData(5, 1, 0)]
    [InlineData(4, 0, 1)]
    [InlineData(8, 1, 1)]
    [InlineData(6, 2, 0)]
    public void Names_that_dont_fill_the_courts_are_refused(int count, int doubles, int singles)
    {
        Assert.Throws<ArgumentException>(() => SocialRounds.Draw(Ranked(count, "ABCDEFGH"), Shape(SocialFormat.FullRedraw, 2, doubles, singles)));
    }

    [Fact]
    public void A_weeks_seed_comes_from_the_Social_and_the_date_alone()
    {
        var socialId = Guid.Parse("0b4c6a52-58f1-4d6e-9f0e-6f5f3b8b2a11");

        Assert.Equal(252_526_523, SocialDraw.SeedOf(socialId, new DateOnly(2026, 7, 11)));
        Assert.NotEqual(SocialDraw.SeedOf(socialId, new DateOnly(2026, 7, 11)), SocialDraw.SeedOf(socialId, new DateOnly(2026, 7, 18)));
    }

    [Theory]
    [InlineData("19:00", "21:00", 20, 6)]
    [InlineData("19:00", "21:00", 25, 4)]
    [InlineData("10:00", "10:30", 30, 1)]
    public void A_weeks_rounds_are_its_length_divided_by_its_round(string start, string end, int round, int rounds)
    {
        Assert.Equal(rounds, SocialDraw.RoundsOf(TimeOnly.Parse(start, CultureInfo.InvariantCulture), TimeOnly.Parse(end, CultureInfo.InvariantCulture), round));
    }
}
