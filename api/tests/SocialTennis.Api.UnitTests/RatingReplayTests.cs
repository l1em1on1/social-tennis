using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

/// <summary>With no Level a Rating starts at 1,000; at Level 2, at 1,400.</summary>
public class RatingReplayTests
{
    private static readonly Guid A = new("00000000-0000-0000-0000-00000000000a");
    private static readonly Guid B = new("00000000-0000-0000-0000-00000000000b");
    private static readonly Guid C = new("00000000-0000-0000-0000-00000000000c");
    private static readonly Guid D = new("00000000-0000-0000-0000-00000000000d");

    private static readonly DateOnly July = new(2027, 7, 1);

    private const int Precision = 6;

    private static RatingGame Beat(
        Guid winner, Guid loser, int winnerGames = 12, int loserGames = 8, int day = 1, double weight = RatingReplay.LeagueGameWeight, bool retired = false) =>
        new(July.AddDays(day - 1), [winner], [loser], 1, winnerGames, loserGames, retired, weight);

    /// <summary>As one given before Levels were recorded with their time.</summary>
    private static RatingLevel Before(Guid player, int level) => new(player, level, null);

    private static RatingLevel On(int day, Guid player, int? level) => new(player, level, July.AddDays(day - 1));

    private static IReadOnlyDictionary<Guid, double> Replay(IEnumerable<RatingGame> games, params RatingLevel[] levels) =>
        RatingReplay.Replay(RatingFormula.Main, [A, B, C, D], games, levels);

    [Fact]
    public void A_Level_starts_400_above_the_one_below_from_1000_and_no_Level_starts_at_1000()
    {
        Assert.Equal([1_000, 1_000, 1_400, 1_800, 2_200, 2_600], new int?[] { null, 1, 2, 3, 4, 5 }.Select(RatingFormula.Main.StartOf));
        var ratings = Replay([], Before(B, 2), Before(C, 5));
        Assert.Equal([1_000.0, 1_400, 2_600, 1_000], new[] { A, B, C, D }.Select(p => ratings[p]));
    }

    [Fact]
    public void A_6_4_6_4_win_between_equals_moves_each_Side_about_10()
    {
        // 16 × (1 + 2 × (12/20 − ½)) × (1 − ½) = 9.6.
        var ratings = Replay([Beat(A, B)]);

        Assert.Equal(1_009.6, ratings[A], Precision);
        Assert.Equal(990.4, ratings[B], Precision);
    }

    [Fact]
    public void Beating_a_stronger_Side_moves_further_and_a_favourites_win_little()
    {
        // B is a Level up: expected to win 10 games in 11. 16 × 1.2 × 10/11, and × 1/11.
        var upset = Replay([Beat(A, B)], Before(B, 2));
        Assert.Equal(1_000 + (19.2 * 10 / 11), upset[A], Precision);
        Assert.Equal(1_400 - (19.2 * 10 / 11), upset[B], Precision);

        var expected = Replay([Beat(B, A)], Before(B, 2));
        Assert.Equal(1_400 + (19.2 / 11), expected[B], Precision);
        Assert.Equal(1_000 - (19.2 / 11), expected[A], Precision);
    }

    [Fact]
    public void A_6_0_6_0_win_moves_twice_the_narrowest_win_and_a_win_on_Sets_with_fewer_games_is_the_narrowest()
    {
        var whitewash = Replay([Beat(A, B, 12, 0)]);
        // 0–6 6–5 6–1: won on Sets, with as many games as the loser.
        var narrowest = Replay([Beat(A, B, 12, 12)]);
        // 0–6 6–5 6–5: fewer games than the loser.
        var fewer = Replay([Beat(A, B, 12, 16)]);

        Assert.Equal(1_016, whitewash[A], Precision);
        Assert.Equal(1_008, narrowest[A], Precision);
        Assert.Equal(2 * (narrowest[A] - 1_000), whitewash[A] - 1_000, Precision);
        Assert.Equal(narrowest[A], fewer[A], Precision);
        Assert.Equal(992, fewer[B], Precision);
    }

    [Fact]
    public void Doubles_partners_move_together_by_their_Sides_amount_from_its_average()
    {
        // A (1,400) and B (1,000) average 1,200, against C and D at 1,000: a 6–4 set.
        var game = new RatingGame(July, [A, B], [C, D], 1, 6, 4, Retired: false, RatingReplay.LeagueGameWeight);
        var ratings = Replay([game], Before(A, 2));

        var move = 16 * 1.2 * (1 - (1 / (1 + Math.Pow(10, -200.0 / 400))));
        Assert.Equal(1_400 + move, ratings[A], Precision);
        Assert.Equal(1_000 + move, ratings[B], Precision);
        Assert.Equal(1_000 - move, ratings[C], Precision);
        Assert.Equal(1_000 - move, ratings[D], Precision);
    }

    [Fact]
    public void A_Social_game_at_half_weight_moves_half_as_far()
    {
        var social = Replay([Beat(A, B, 6, 2, weight: RatingReplay.WeightOf(SocialRatingWeight.Half))]);
        var league = Replay([Beat(A, B, 6, 2)]);

        Assert.Equal(1_006, social[A], Precision);
        Assert.Equal(994, social[B], Precision);
        Assert.Equal(1_012, league[A], Precision);
    }

    [Fact]
    public void A_level_score_moves_the_stronger_Side_down_a_little_and_the_weaker_up()
    {
        // 5–5 at a Social: a half each, by the narrowest margin. 16 × ½ × (½ − 10/11).
        var level = new RatingGame(July, [A], [B], 0, 5, 5, Retired: false, RatingReplay.WeightOf(SocialRatingWeight.Half));
        var ratings = Replay([level], Before(A, 2));

        Assert.Equal(1_400 + (8 * (0.5 - (10.0 / 11))), ratings[A], Precision);
        Assert.Equal(1_000 - (8 * (0.5 - (10.0 / 11))), ratings[B], Precision);
    }

    [Fact]
    public void A_Retirement_and_a_game_with_no_games_played_dont_count()
    {
        var retired = Beat(A, B, 7, 3, retired: true);
        // A Social's game can be scored 0–0. A Walkover takes no Score, so the job never reads one.
        var noGames = Beat(C, D, 0, 0);

        var ratings = Replay([retired, noGames]);

        Assert.All(ratings.Values, rating => Assert.Equal(1_000, rating));
        Assert.False(RatingReplay.Counts(retired));
        Assert.False(RatingReplay.Counts(noGames));
        Assert.True(RatingReplay.Counts(Beat(A, B)));
    }

    [Fact]
    public void A_Level_raised_mid_history_lifts_the_Rating_to_its_start_and_games_before_still_count()
    {
        // A beats B on the 1st, is given Level 3 on the 2nd, and beats B again on the 3rd.
        var first = Beat(A, B);
        var then = Replay([first], On(2, A, 3));
        Assert.Equal(1_800, then[A]);
        Assert.Equal(990.4, then[B], Precision);

        var ratings = Replay([first, Beat(A, B, day: 3)], On(2, A, 3));
        Assert.InRange(ratings[A], 1_800.01, 1_801);
        Assert.Equal(990.4 - (ratings[A] - 1_800), ratings[B], Precision);
    }

    [Fact]
    public void A_Level_lowered_mid_history_brings_the_Rating_down_to_its_start()
    {
        // A, at Level 4, beats B, then is given Level 2: at or above Level 3's start, so down to Level 2's.
        var ratings = Replay([Beat(A, B)], Before(A, 4), On(2, A, 2));

        Assert.Equal(1_400, ratings[A]);
        Assert.True(ratings[B] < 1_000);
    }

    [Fact]
    public void A_Level_raised_or_given_lifts_a_Rating_below_its_start_and_never_lowers_one()
    {
        Assert.Equal(1_400, RatingFormula.Main.Fit(1_399.9, 1, 2));
        Assert.Equal(1_500, RatingFormula.Main.Fit(1_500, 1, 2));
        // At or above Level 4's start, raised to 3: left alone, as the wins that took it there still count.
        Assert.Equal(2_250, RatingFormula.Main.Fit(2_250, 2, 3));
        // None before counts as a raise.
        Assert.Equal(1_400, RatingFormula.Main.Fit(1_000, null, 2));
        Assert.Equal(1_900, RatingFormula.Main.Fit(1_900, null, 2));
        Assert.Equal(3_100, RatingFormula.Main.Fit(3_100, 4, 5));
    }

    [Fact]
    public void A_Level_lowered_brings_down_a_Rating_at_or_above_the_next_Levels_start_and_never_lifts_one()
    {
        Assert.Equal(1_400, RatingFormula.Main.Fit(1_800, 3, 2));
        Assert.Equal(1_799.9, RatingFormula.Main.Fit(1_799.9, 3, 2));
        // Below Level 2's start, lowered to 2: left alone.
        Assert.Equal(1_300, RatingFormula.Main.Fit(1_300, 3, 2));
        Assert.Equal(2_200, RatingFormula.Main.Fit(3_100, 5, 4));
    }

    [Fact]
    public void A_Level_taken_away_or_given_again_leaves_the_Rating()
    {
        Assert.Equal(1_500, RatingFormula.Main.Fit(1_500, 2, null));
        Assert.Equal(1_300, RatingFormula.Main.Fit(1_300, 2, 2));
    }

    [Fact]
    public void Each_Level_change_is_fitted_from_the_Level_before_it()
    {
        // A is given Level 5, lowered to 4, raised to 5 again, then has it taken away and is given Level 2: from none,
        // a raise, which leaves 2,600 alone.
        Assert.Equal(2_200, Replay([], Before(A, 5), On(2, A, 4))[A]);
        Assert.Equal(2_600, Replay([], Before(A, 5), On(2, A, 4), On(3, A, 5))[A]);
        Assert.Equal(2_600, Replay([], Before(A, 5), On(2, A, null), On(3, A, 2))[A]);
    }

    [Fact]
    public void A_Level_given_on_a_games_date_counts_before_it_and_games_go_by_date_whatever_order_they_come_in()
    {
        // Given Level 2 on the 2nd, A plays that day's game from 1,400.
        var ratings = Replay([Beat(A, B, day: 2)], On(2, A, 2));
        Assert.Equal(1_400 + (19.2 / 11), ratings[A], Precision);

        // B beats C on the 1st, then A beats B on the 2nd: the same given the other way round.
        var inOrder = Replay([Beat(B, C, day: 1), Beat(A, B, day: 2)]);
        var reversed = Replay([Beat(A, B, day: 2), Beat(B, C, day: 1)]);
        Assert.Equal(inOrder, reversed);
        Assert.NotEqual(1_009.6, inOrder[A], Precision);
    }

    [Fact]
    public void No_game_moves_a_Rating_32_or_more()
    {
        // The widest upset there is: no Level against Level 5, 6–0 6–0, in full.
        var ratings = Replay([Beat(A, B, 12, 0)], Before(B, 5));

        Assert.InRange(ratings[A] - 1_000, 31.99, 32 - 1e-9);
        Assert.InRange(2_600 - ratings[B], 31.99, 32 - 1e-9);
    }

    [Fact]
    public void Only_the_Players_asked_for_are_given_and_a_guest_moves_the_others_as_anyone_does()
    {
        var guest = Guid.NewGuid();
        var ratings = RatingReplay.Replay(RatingFormula.Main, [A], [Beat(guest, A)], []);

        Assert.Equal([A], ratings.Keys);
        Assert.Equal(990.4, ratings[A], Precision);
    }

    [Fact]
    public void A_first_Level_given_after_a_past_game_moves_back_to_it_and_no_other_Level_moves()
    {
        // A played past games on the 3rd and 5th, and B on the 9th; C none.
        RatingGame[] past = [Beat(A, D, day: 5), Beat(A, D, day: 3), Beat(B, D, day: 9)];

        var given = RatingReplay.FirstLevelsBefore(
            [On(10, A, 2), On(12, A, 3), On(8, B, 2), On(10, C, 2), Before(D, 1)], past);

        // A's first back to the 3rd, A's second as given; B's came first, C and D had none before theirs.
        Assert.Equal([On(3, A, 2), On(12, A, 3), On(8, B, 2), On(10, C, 2), Before(D, 1)], given);
    }

    [Fact]
    public void A_formula_says_where_ratings_start_and_how_far_a_game_moves_them()
    {
        var formula = new RatingFormula(Start: 500, LevelStep: 100, K: 40, Margin: 0);

        // C starts a Level up, at 600. A 12–0 win between equals: 40 × 1 × ½, the margin counting for nothing.
        var ratings = RatingReplay.Replay(formula, [A, B, C], [Beat(A, B, 12, 0)], [Before(C, 2)]);

        Assert.Equal(520, ratings[A], Precision);
        Assert.Equal(480, ratings[B], Precision);
        Assert.Equal(600, ratings[C], Precision);
    }

    [Fact]
    public void Games_are_counted_for_everyone_who_played_one_that_counts()
    {
        var counted = RatingReplay.GamesCounted([Beat(A, B), Beat(A, C), Beat(D, A, 0, 0), Beat(D, B, retired: true)]);

        Assert.Equal(new Dictionary<Guid, int> { [A] = 2, [B] = 1, [C] = 1 }.OrderBy(c => c.Key), counted.OrderBy(c => c.Key));
    }

    [Fact]
    public void Club_history_skips_retirements_and_games_with_no_club_weight()
    {
        var history = RatingReplay.ClubHistory([
            Beat(A, B), Beat(A, C, day: 2), Beat(B, A, day: 3, retired: true), Beat(D, A, day: 4, weight: 0)]);

        Assert.Equal(2, history[A].Count);
        Assert.Equal(July.AddDays(1), history[A].Last);
        Assert.Equal(July, history[B].Last);
        Assert.DoesNotContain(D, history.Keys);
    }
}
