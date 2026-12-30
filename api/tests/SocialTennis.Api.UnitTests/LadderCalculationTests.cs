using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues;
using SocialTennis.Api.Features.Leagues.Contracts;
using static SocialTennis.Api.Features.Leagues.LadderCalculation;

namespace SocialTennis.Api.UnitTests;

public class LadderCalculationTests
{
    private static readonly DateTimeOffset Now = new(2027, 7, 11, 12, 0, 0, TimeSpan.Zero);

    private static readonly ScoreFormat OneSetOf6 = new(6, 1, false);

    // Eight Teams, top first. Singles has three in each of two Divisions, Foursomes four.
    private static readonly Guid[] Teams = [.. Enumerable.Range(1, 8).Select(n => new Guid(n, 0, 0, new byte[8]))];

    private static PlacedStage Stage(LeagueType type, bool open = true, Guid? withdrawn = null)
    {
        var size = type == LeagueType.Foursomes ? 4 : 3;
        return new PlacedStage(
            Guid.NewGuid(),
            type,
            OneSetOf6,
            type == LeagueType.Foursomes ? null : StandingsMode.Standard,
            open,
            [
                .. Teams.Take(size * 2).Select((team, index) => new PlacedTeam(
                    (index / size) + 1, new LadderCompetitor(team, index + 1, [new LadderPlayer(team, $"Player {index + 1}")], team == withdrawn))),
            ]);
    }

    private static PlacedGame Game(int division, int[] first, int[] second, (int First, int Second)? set, bool notPlayed = false, ScoreConfirmation? confirmation = null) =>
        new(
            Guid.NewGuid(),
            division,
            [.. first.Select(place => new SideTeam(1, Teams[place])), .. second.Select(place => new SideTeam(2, Teams[place]))],
            set is { } played
                ? new EnteredScore(played.First > played.Second ? 1 : 2, false, [new ScoreSet(played.First, played.Second, null, null)], confirmation)
                : null,
            notPlayed,
            null,
            null,
            null);

    /// <summary>The top of each Division wins both its Games, and the second beats the third.</summary>
    private static PlacedGame[] SinglesPlayed() =>
    [
        .. new[] { (Division: 1, Top: 0), (Division: 2, Top: 3) }.SelectMany(d => new[]
        {
            Game(d.Division, [d.Top], [d.Top + 1], (6, 2)),
            Game(d.Division, [d.Top], [d.Top + 2], (6, 2)),
            Game(d.Division, [d.Top + 1], [d.Top + 2], (6, 2)),
        }),
    ];

    /// <summary>
    /// In Division 1 the first is clear and the other three are level for last. In Division 2 first and last are clear.
    /// </summary>
    private static PlacedGame[] FoursomesLevelForLast() =>
    [
        Game(1, [0, 1], [2, 3], (6, 4)),
        Game(1, [0, 2], [1, 3], (6, 4)),
        Game(1, [0, 3], [1, 2], (6, 4)),
        Game(2, [4, 5], [6, 7], (6, 2)),
        Game(2, [4, 6], [5, 7], (6, 2)),
        Game(2, [4, 7], [5, 6], (4, 6)),
    ];

    private static StageLadder.Ladder Ladder(
        PlacedStage stage,
        IReadOnlyList<PlacedGame> games,
        IReadOnlyList<PlayersMark>? marks = null,
        IReadOnlyList<StageLadder.RegularThen>? regularsThen = null,
        IReadOnlyList<Guid>? partnersLeaving = null,
        DateTimeOffset? now = null) =>
        LadderCalculation.Of(stage, games, marks ?? [], (regularsThen ?? []).ToLookup(r => r.GameId), partnersLeaving ?? [], now ?? Now);

    private static (Guid, StandingMove?)[] Moves(StageLadder.Ladder ladder, int division) =>
        [.. ladder.Divisions[division - 1].Standings.Select(s => (s.TeamId, s.Move))];

    private static void AssertAwaitsNothing(LadderAwaiting awaiting)
    {
        Assert.Empty(awaiting.UnscoredGameIds);
        Assert.Empty(awaiting.Ties);
        Assert.Empty(awaiting.PartnersLeaving);
        Assert.Empty(awaiting.QueriedGameIds);
    }

    [Fact]
    public void With_every_Game_scored_the_last_goes_down_the_first_up_and_nothing_waits()
    {
        var ladder = Ladder(Stage(LeagueType.SinglesMixed), SinglesPlayed());

        Assert.Equal([(Teams[0], StandingMove.Stays), (Teams[1], StandingMove.Stays), (Teams[2], StandingMove.Down)], Moves(ladder, 1));
        Assert.Equal([(Teams[3], StandingMove.Up), (Teams[4], StandingMove.Stays), (Teams[5], StandingMove.Stays)], Moves(ladder, 2));
        AssertAwaitsNothing(ladder.Awaiting);
    }

    [Fact]
    public void Games_come_in_ladder_order_whatever_order_they_were_read_in()
    {
        var games = SinglesPlayed();
        var foursomes = FoursomesLevelForLast();

        var singles = Ladder(Stage(LeagueType.SinglesMixed), [.. games.Reverse()]);
        // The Sides' own Teams are turned round too.
        var pairs = Ladder(Stage(LeagueType.Foursomes), [.. foursomes.Reverse().Select(g => g with { Sides = [.. g.Sides.Reverse()] })]);

        Assert.Equal(games.Select(g => g.Id), singles.Divisions.SelectMany(d => d.Games).Select(g => g.Id));
        Assert.Equal(foursomes.Select(g => g.Id), pairs.Divisions.SelectMany(d => d.Games).Select(g => g.Id));
        var first = pairs.Divisions[0].Games[0];
        Assert.Equal((Teams[0], Teams[1], Teams[2], Teams[3]), (first.FirstTeamId, first.FirstPartnerTeamId, first.SecondTeamId, first.SecondPartnerTeamId));
    }

    [Fact]
    public void An_unscored_Game_waits_and_one_marked_not_played_doesnt()
    {
        var games = SinglesPlayed();
        games[1] = Game(1, [0], [2], null);
        games[4] = Game(2, [3], [5], null, notPlayed: true);

        var ladder = Ladder(Stage(LeagueType.SinglesMixed), games);

        Assert.Equal([games[1].Id], ladder.Awaiting.UnscoredGameIds);
        Assert.True(ladder.Divisions[1].Games.Single(g => g.Id == games[4].Id).NotPlayed);
    }

    [Fact]
    public void A_queried_Score_counts_as_entered_and_waits_until_the_Stage_closes()
    {
        var confirmation = new ScoreConfirmation { AskedSide = 2, AnswerBy = Now.AddDays(3) };
        confirmation.Query(Teams[1], new ScoreValue { PlayedOn = new DateOnly(2027, 7, 10), Sets = [new ScoreSet(2, 6, null, null)], Winner = 2 }, null, Now);
        var games = SinglesPlayed();
        games[0] = Game(1, [0], [1], (6, 2), confirmation: confirmation);

        var open = Ladder(Stage(LeagueType.SinglesMixed), games);
        var closed = Ladder(Stage(LeagueType.SinglesMixed, open: false), games);

        Assert.Equal([games[0].Id], open.Awaiting.QueriedGameIds);
        Assert.Equal((Teams[0], 2), (open.Divisions[0].Standings[0].TeamId, open.Divisions[0].Standings[0].Won));
        AssertAwaitsNothing(closed.Awaiting);
        Assert.Null(closed.Divisions[0].Games[0].Score!.Confirmation);
    }

    [Fact]
    public void A_Score_nobody_answered_stands_once_the_time_given_is_up()
    {
        var games = SinglesPlayed();
        games[0] = Game(1, [0], [1], (6, 2), confirmation: new ScoreConfirmation { AskedSide = 2, AnswerBy = Now });

        ScoreConfirmationStatus? StatusAt(DateTimeOffset now) =>
            Ladder(Stage(LeagueType.SinglesMixed), games, now: now).Divisions[0].Games[0].Score!.Confirmation;

        Assert.Equal(ScoreConfirmationStatus.Waiting, StatusAt(Now.AddTicks(-1)));
        Assert.Null(StatusAt(Now));
    }

    [Fact]
    public void A_tie_for_last_waits_until_the_Players_mark_who_goes_down()
    {
        var stage = Stage(LeagueType.Foursomes);
        var games = FoursomesLevelForLast();
        Guid[] level = [Teams[1], Teams[2], Teams[3]];
        var mark = new PlayersMark(1, TieMarkPlace.Down, level, Teams[1], "Player 4", Now);

        var before = Ladder(stage, games);
        var after = Ladder(stage, games, [mark]);

        Assert.Equal(level, before.Awaiting.Ties.Single().TeamIds);
        Assert.Null(before.Divisions[0].PlayersTies.Single().Mark);
        Assert.Equal([(Teams[0], StandingMove.Stays), (Teams[1], null), (Teams[2], null), (Teams[3], null)], Moves(before, 1));

        AssertAwaitsNothing(after.Awaiting);
        Assert.Equal(new LadderTieMark(Teams[1], "Player 4", Now), after.Divisions[0].PlayersTies.Single().Mark);
        Assert.Equal(
            [(Teams[0], StandingMove.Stays), (Teams[2], StandingMove.Stays), (Teams[3], StandingMove.Stays), (Teams[1], StandingMove.Down)],
            Moves(after, 1));
    }

    [Fact]
    public void A_mark_made_for_other_Teams_doesnt_settle_the_tie()
    {
        var ladder = Ladder(
            Stage(LeagueType.Foursomes),
            FoursomesLevelForLast(),
            [new PlayersMark(1, TieMarkPlace.Down, [Teams[1], Teams[2]], Teams[1], "Player 2", Now)]);

        Assert.Single(ladder.Awaiting.Ties);
        Assert.Null(ladder.Divisions[0].PlayersTies.Single().Mark);
    }

    [Fact]
    public void A_closed_Stage_or_a_Game_not_played_asks_the_Players_nothing()
    {
        var notPlayed = FoursomesLevelForLast();
        notPlayed[0] = Game(1, [0, 1], [2, 3], null, notPlayed: true);

        Assert.All(Ladder(Stage(LeagueType.Foursomes, open: false), FoursomesLevelForLast()).Divisions, d => Assert.Empty(d.PlayersTies));
        var leftToTheManager = Ladder(Stage(LeagueType.Foursomes), notPlayed);
        Assert.Empty(leftToTheManager.Divisions[0].PlayersTies);
        Assert.Equal(4, leftToTheManager.Awaiting.Ties.Single().TeamIds.Count);
    }

    [Fact]
    public void A_partner_leaving_waits_and_moves_nobody()
    {
        var games = SinglesPlayed();

        var ladder = Ladder(Stage(LeagueType.DoublesMix), games, partnersLeaving: [Teams[1]]);

        Assert.Equal([Teams[1]], ladder.Awaiting.PartnersLeaving);
        Assert.Equal(Moves(Ladder(Stage(LeagueType.DoublesMix), games), 1), Moves(ladder, 1));
    }

    [Fact]
    public void A_scored_Game_names_the_regulars_it_was_played_for_and_one_to_play_names_none()
    {
        var games = SinglesPlayed();
        games[1] = Game(1, [0], [2], null);

        var ladder = Ladder(
            Stage(LeagueType.SinglesMixed),
            games,
            regularsThen:
            [
                new StageLadder.RegularThen(games[0].Id, 2, Teams[1], "Regular two"),
                new StageLadder.RegularThen(games[0].Id, 1, Teams[0], "Regular one"),
            ]);

        Assert.Equal([["Regular one"], ["Regular two"]], ladder.Divisions[0].Games[0].Regulars!);
        Assert.Null(ladder.Divisions[0].Games[1].Regulars);
    }

    [Fact]
    public void Bonus_points_dont_cost_a_Team_whose_opponent_withdrew()
    {
        var games = SinglesPlayed();
        games[1] = Game(1, [0], [2], null, notPlayed: true);

        int? TopPoints(Guid? withdrawn) =>
            Ladder(Stage(LeagueType.SinglesMixed, withdrawn: withdrawn) with { StandingsMode = StandingsMode.BonusPoints }, games)
                .Divisions[0].Standings.Single(s => s.TeamId == Teams[0]).Points;

        Assert.Equal((2, 3), (TopPoints(null), TopPoints(Teams[2])));
    }
}
