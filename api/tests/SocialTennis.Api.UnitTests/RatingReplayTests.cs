using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

/// <summary>With no Level a Rating starts at 1,500, as at Level 3; at Level 4, at 1,700.</summary>
public class RatingReplayTests
{
    private static readonly Guid A = new("00000000-0000-0000-0000-00000000000a");
    private static readonly Guid B = new("00000000-0000-0000-0000-00000000000b");
    private static readonly Guid C = new("00000000-0000-0000-0000-00000000000c");
    private static readonly Guid D = new("00000000-0000-0000-0000-00000000000d");

    private static readonly DateOnly July = new(2027, 7, 1);

    private const int Precision = 4;

    private static RatingGame Beat(
        Guid winner, Guid loser, int winnerGames = 12, int loserGames = 8, int day = 1, double weight = RatingReplay.LeagueGameWeight, bool retired = false) =>
        new(July.AddDays(day - 1), [winner], [loser], 1, winnerGames, loserGames, retired, weight);

    /// <summary>As one given before Levels were recorded with their time.</summary>
    private static RatingLevel Before(Guid player, int level) => new(player, level, null);

    private static RatingLevel On(int day, Guid player, int? level) => new(player, level, July.AddDays(day - 1));

    private static IReadOnlyDictionary<Guid, double> Replay(IEnumerable<RatingGame> games, params RatingLevel[] levels) =>
        RatingReplay.Replay([A, B, C, D], games, levels);

    private static RatingGame Doubles(int day, Guid[] first, Guid[] second, int winner) =>
        new(July.AddDays(day - 1), first, second, winner, 6, 4, Retired: false, RatingReplay.LeagueGameWeight);

    [Fact]
    public void A_Level_starts_200_above_the_one_below_with_none_at_the_middle_ones()
    {
        Assert.Equal([1_500, 1_100, 1_300, 1_500, 1_700, 1_900], new int?[] { null, 1, 2, 3, 4, 5 }.Select(RatingScale.StartOf));
        var ratings = Replay([], Before(B, 2), Before(C, 5));
        Assert.Equal([1_500.0, 1_300, 1_900, 1_500], new[] { A, B, C, D }.Select(p => ratings[p]));
    }

    [Fact]
    public void A_win_moves_up_and_a_defeat_down_whatever_the_margin()
    {
        var close = Replay([Beat(A, B, 12, 11)]);
        var whitewash = Replay([Beat(A, B, 12, 0)]);

        Assert.True(close[A] > 1_500);
        Assert.Equal(3_000, close[A] + close[B], Precision);
        Assert.Equal(close, whitewash);
    }

    [Fact]
    public void Beating_a_stronger_Side_moves_further_than_beating_a_weaker_one()
    {
        var upset = Replay([Beat(A, B)], Before(B, 4))[A] - 1_500;
        var expected = Replay([Beat(A, B)], Before(B, 2))[A] - 1_500;

        Assert.True(upset > expected);
        Assert.True(expected > 0);
    }

    [Fact]
    public void Doubles_partners_move_from_their_Sides_average_on_each_date()
    {
        // Worked out separately, by the script that compared the formulas.
        var ratings = Replay(
            [Doubles(1, [A, B], [C, D], 1), Doubles(1, [A, C], [B, D], 0), Doubles(3, [A, D], [B, C], 2)], Before(A, 4), Before(D, 2));

        Assert.Equal(1_615.4470, ratings[A], Precision);
        Assert.Equal(1_711.6387, ratings[B], Precision);
        Assert.Equal(1_490.9597, ratings[C], Precision);
        Assert.Equal(1_181.9546, ratings[D], Precision);
    }

    [Fact]
    public void A_Social_game_at_half_weight_moves_less_and_at_none_not_at_all()
    {
        double Moved(SocialRatingWeight weight) => Replay([Beat(A, B, weight: RatingReplay.WeightOf(weight))])[A] - 1_500;

        Assert.InRange(Moved(SocialRatingWeight.Half), 1, Moved(SocialRatingWeight.Full) - 1);
        Assert.Equal(0, Moved(SocialRatingWeight.None));
    }

    [Fact]
    public void A_level_score_moves_the_stronger_Side_down_and_the_weaker_up()
    {
        var level = new RatingGame(July, [A], [B], 0, 5, 5, Retired: false, RatingReplay.LeagueGameWeight);
        var ratings = Replay([level], Before(A, 4));

        Assert.True(ratings[A] < 1_700);
        Assert.True(ratings[B] > 1_500);
    }

    [Fact]
    public void A_Retirement_and_a_game_with_no_games_played_dont_count()
    {
        var retired = Beat(A, B, 7, 3, retired: true);
        // A Social's game can be scored 0–0. A Walkover takes no Score, so the job never reads one.
        var noGames = Beat(C, D, 0, 0);

        Assert.All(Replay([retired, noGames]).Values, rating => Assert.Equal(1_500, rating));
        Assert.False(RatingReplay.Counts(retired));
        Assert.False(RatingReplay.Counts(noGames));
        Assert.True(RatingReplay.Counts(Beat(A, B)));
    }

    [Fact]
    public void A_settled_Rating_moves_less_than_a_new_one()
    {
        // A and B take turns to win for 30 days, then B beats C, who's new.
        var settled = Enumerable.Range(1, 30).Select(day => day % 2 == 0 ? Beat(A, B, day: day) : Beat(B, A, day: day)).ToList();
        var before = Replay(settled);
        var after = Replay([.. settled, Beat(B, C, day: 31)]);

        Assert.True(after[B] - before[B] < (before[C] - after[C]) / 2);
    }

    [Fact]
    public void A_Rating_grows_less_sure_while_its_Player_is_away()
    {
        // The same games, with 60 dates others played on in between the last two.
        List<RatingGame> Played(int last) =>
            [.. Enumerable.Range(1, 20).Select(day => day % 2 == 0 ? Beat(A, B, day: day) : Beat(B, A, day: day)), Beat(A, B, day: last)];
        var others = Enumerable.Range(21, 60).Select(day => Beat(C, D, day: day));

        var straightBack = Replay(Played(21));
        var afterAGap = Replay([.. Played(81), .. others]);

        Assert.True(afterAGap[A] > straightBack[A]);
    }

    [Fact]
    public void A_Level_change_after_the_first_game_leaves_the_Rating_alone_and_one_before_it_moves_the_start()
    {
        var game = Beat(A, B, day: 5);

        Assert.Equal(Replay([game], Before(A, 2)), Replay([game], Before(A, 2), On(6, A, 5), On(7, A, null)));
        Assert.Equal(Replay([game], Before(A, 5)), Replay([game], Before(A, 2), On(4, A, 5)));
        // C hasn't played, so starts at the latest.
        Assert.Equal(1_700, Replay([game], Before(C, 2), On(6, C, 4))[C]);
    }

    [Fact]
    public void A_Level_given_on_a_games_date_counts_before_it_and_games_go_by_date_whatever_order_they_come_in()
    {
        Assert.Equal(Replay([Beat(A, B, day: 2)], Before(A, 4)), Replay([Beat(A, B, day: 2)], On(2, A, 4)));
        Assert.NotEqual(Replay([Beat(A, B, day: 2)], On(2, A, 4))[A], Replay([Beat(A, B, day: 2)], Before(A, 3), On(3, A, 4))[A], Precision);

        var inOrder = Replay([Beat(B, C, day: 1), Beat(A, B, day: 2)]);
        var reversed = Replay([Beat(A, B, day: 2), Beat(B, C, day: 1)]);
        Assert.Equal(inOrder, reversed);
        Assert.NotEqual(Replay([Beat(A, B)])[A], inOrder[A], Precision);
    }

    [Fact]
    public void Only_the_Players_asked_for_are_given_and_a_guest_moves_the_others_as_anyone_does()
    {
        var guest = Guid.NewGuid();
        var ratings = RatingReplay.Replay([A], [Beat(guest, A)], []);

        Assert.Equal([A], ratings.Keys);
        Assert.Equal(Replay([Beat(B, A)])[A], ratings[A], Precision);
    }

    [Fact]
    public void A_first_Level_given_after_the_first_game_is_where_its_Player_starts()
    {
        RatingGame[] games = [Beat(A, B, day: 3), Beat(A, C, day: 5)];

        Assert.Equal(Replay(games, Before(A, 2)), Replay(games, On(10, A, 2), On(12, A, 4)));
        // Taken away before the first game, so there was none then.
        Assert.Equal(Replay(games, Before(A, 2)), Replay(games, On(1, A, 5), On(2, A, null), On(10, A, 2)));
    }

    [Fact]
    public void A_Level_put_right_or_taken_away_the_same_day_never_counts()
    {
        var game = Beat(A, B, day: 3);

        Assert.Equal(
            Replay([game], Before(A, 4), Before(B, 2)),
            Replay([game], On(10, A, 1), On(10, A, 4), On(10, B, 5), On(10, B, null), On(20, B, 2)));
    }

    [Fact]
    public void A_Level_from_before_they_were_dated_is_the_first_wherever_it_comes_in_the_list()
    {
        var game = Beat(A, B, day: 3);

        Assert.Equal(Replay([game], Before(A, 2)), Replay([game], On(10, A, 4), Before(A, 2)));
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
        var history = RatingReplay.ClubHistory(GameKind.Singles, [
            Beat(A, B), Beat(A, C, day: 2), Beat(B, A, day: 3, retired: true), Beat(D, A, day: 4, weight: 0)]);

        Assert.Equal(2, history[A].Count);
        Assert.Equal(July.AddDays(1), history[A].Last);
        Assert.Equal(July, history[B].Last);
        Assert.DoesNotContain(D, history.Keys);
    }

    [Fact]
    public void Each_kind_of_game_counts_in_full_toward_its_own_Rating_and_at_half_toward_the_other()
    {
        var singles = Beat(A, B, weight: 0.5);
        var doubles = Doubles(2, [A, B], [C, D], 1);

        Assert.Equal([0.5, 0.5], RatingReplay.Toward(GameKind.Singles, [singles, doubles]).Select(g => g.Weight));
        Assert.Equal([0.25, 1], RatingReplay.Toward(GameKind.Doubles, [singles, doubles]).Select(g => g.Weight));
        Assert.Equal(1, RatingReplay.ClubHistory(GameKind.Singles, [singles, doubles])[A].Count);
        Assert.Equal(July.AddDays(1), RatingReplay.ClubHistory(GameKind.Doubles, [singles, doubles])[A].Last);
    }
}
