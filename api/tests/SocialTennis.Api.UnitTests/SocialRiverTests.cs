using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

/// <summary>
/// Up and down the river's later rounds (#16, PR 7): each from the scores of the one before. Names are letters, A the
/// top of the list and the strongest, as in <see cref="SocialRoundsTests"/>. A round played is written with its winners:
/// "AD>BC" is A and D beating B and C, "EH&lt;FG" E and H losing to F and G, and "I-J" a game with no winner (the
/// singles court beside the river).
/// </summary>
public class SocialRiverTests
{
    private static int Place(char letter) => letter - 'A' + 1;

    private static string Letter(int place) => ((char)('A' + place - 1)).ToString();

    private static string Show(IReadOnlyList<DrawnGame> games) =>
        string.Join(" | ", games.Select(g => string.Concat(g.Side1.Select(Letter)) + "-" + string.Concat(g.Side2.Select(Letter))));

    /// <summary>A round played, court 1 first.</summary>
    private static List<PlayedGame> Played(string round) =>
    [
        .. round.Split(" | ").Select((game, court) =>
        {
            var mark = game.IndexOfAny(['>', '<', '-']);
            int? winner = game[mark] switch { '>' => 1, '<' => 2, _ => null };
            return new PlayedGame(court + 1, [.. game[..mark].Select(Place)], [.. game[(mark + 1)..].Select(Place)], winner);
        }),
    ];

    private static List<DrawEntrant> Ranked(int count, string ticks = "") =>
        [.. Enumerable.Range(0, count).Select(i => new DrawEntrant(count - i, null, ticks.Contains(Letter(i + 1), StringComparison.Ordinal)))];

    private static DrawShape River(int doubles, int singles = 0) => new(SocialFormat.UpAndDownTheRiver, RiverStart.ByLevel, 6, doubles, singles, 7);

    private static string Next(List<DrawEntrant> entrants, DrawShape shape, params string[] rounds) =>
        Show(SocialRounds.RiverNext(entrants, shape, [.. rounds.Select(Played)]));

    [Fact]
    public void Winners_go_up_a_court_losers_go_down_and_pairs_split()
    {
        // Court 1's winners, A and D, stay, and court 2's winners, F and G, come up. B and C go down to court 2, where
        // I and L, court 3's winners, come up. E and H go down to court 3, where J and K, its losers, stay. Each pair
        // splits, so the game is as even as it can be: A and G against D and F.
        Assert.Equal("AG-DF | BL-CI | EK-HJ", Next(Ranked(12), River(3), "AD>BC | EH<FG | IL>JK"));
    }

    [Fact]
    public void On_one_court_the_pairs_split_with_a_new_partner_each_round_as_long_as_there_is_one()
    {
        Assert.Equal("AC-BD", Next(Ranked(4), River(1), "AD>BC"));
        // A and C won: A and B against C and D is the one way left with new partners, though it isn't even.
        Assert.Equal("AB-CD", Next(Ranked(4), River(1), "AD>BC", "AC>BD"));
        // Losing makes no difference on one court: everyone stays.
        Assert.Equal("AC-BD", Next(Ranked(4), River(1), "AD<BC"));
    }

    [Fact]
    public void A_week_of_singles_only_moves_one_a_side()
    {
        Assert.Equal("A-D | B-E | C-F", Next(Ranked(6), River(0, 3), "A>B | C<D | E>F"));
    }

    [Fact]
    public void The_singles_court_beside_the_river_goes_in_turns_and_those_coming_off_take_the_places_of_those_going_on()
    {
        // Round 1 gave it to I and J. C and F, who also ticked, haven't had a turn: F was going up to court 1 and C
        // staying on court 2, so I takes F's place and J takes C's.
        Assert.Equal("AI-DG | BH-EJ | C-F", Next(Ranked(10, "CFIJ"), River(2, 1), "AD>BC | EH<FG | I-J"));
    }

    [Fact]
    public void With_fewer_than_two_who_ticked_holding_places_the_two_on_the_singles_court_stay()
    {
        // J's place went to someone who didn't tick: only I has.
        Assert.Equal("AG-DF | BH-CE | I-J", Next(Ranked(10, "I"), River(2, 1), "AD>BC | EH<FG | I-J"));
    }

    [Fact]
    public void Every_court_of_the_river_needs_a_winner()
    {
        Assert.Throws<ArgumentException>(() => Next(Ranked(8), River(2), "AD>BC | EH-FG"));
        Assert.Throws<ArgumentException>(() => Next(Ranked(8), River(2), "AD>BC"));
    }

    [Fact]
    public void The_same_scores_always_give_the_same_round()
    {
        var once = Next(Ranked(16, "ABCD"), River(4), "AD>BC | EH<FG | IL>JK | MP<NO");

        Assert.Equal(once, Next(Ranked(16, "ABCD"), River(4), "AD>BC | EH<FG | IL>JK | MP<NO"));
    }
}
