using SocialTennis.Api.Domain;
using static SocialTennis.Api.Domain.GameOperation;

namespace SocialTennis.Api.UnitTests;

/// <summary>
/// What may happen to a League Game, cell by cell. P is a Player who plays in the Game, M someone who runs its
/// League; "no-op" is already so: the write changes nothing, and answers as if it had.
/// </summary>
public class GameRulesTests
{
    /// <summary>
    /// <see cref="GameRules"/>' table, as built. The Game's own state comes before its Stage's (ADR-0017), which
    /// decides Arrange on a scored Game in a closed Stage; Enter, Record and Arrange on a not-played Game in a closed
    /// Stage; and Correct and Override on a not-played Game.
    /// </summary>
    private const string Table = """
        | State              | Enter (P)      | Correct (P)  | Arrange (P)    | Record (M)     | Override (M) | Mark not played (M) | Undo (M)     |
        | ------------------ | -------------- | ------------ | -------------- | -------------- | ------------ | ------------------- | ------------ |
        | no Score, open     | ok             | not-scored   | ok             | ok             | not-scored   | ok                  | no-op        |
        | scored, open       | already-scored | ok           | already-scored | already-scored | ok           | already-scored      | no-op        |
        | not played, open   | not-played     | not-played   | not-played     | not-played     | not-played   | no-op               | ok           |
        | no Score, closed   | stage-closed   | not-scored   | stage-closed   | stage-closed   | not-scored   | stage-closed        | stage-closed |
        | scored, closed     | already-scored | stage-closed | already-scored | already-scored | ok           | already-scored      | stage-closed |
        | not played, closed | not-played     | not-played   | not-played     | not-played     | not-played   | stage-closed        | stage-closed |
        """;

    private static readonly GameOperation[] Columns = [EnterScore, CorrectScore, Arrange, RecordScore, OverrideScore, MarkNotPlayed, UndoNotPlayed];

    private static readonly Dictionary<string, GameState> States = new()
    {
        ["no Score, open"] = new(Scored: false, NotPlayed: false, StageClosed: false, SideWithdrawn: false),
        ["scored, open"] = new(Scored: true, NotPlayed: false, StageClosed: false, SideWithdrawn: false),
        ["not played, open"] = new(Scored: false, NotPlayed: true, StageClosed: false, SideWithdrawn: false),
        ["no Score, closed"] = new(Scored: false, NotPlayed: false, StageClosed: true, SideWithdrawn: false),
        ["scored, closed"] = new(Scored: true, NotPlayed: false, StageClosed: true, SideWithdrawn: false),
        ["not played, closed"] = new(Scored: false, NotPlayed: true, StageClosed: true, SideWithdrawn: false),
    };

    public static TheoryData<string, GameOperation, string> Cells()
    {
        var cells = new TheoryData<string, GameOperation, string>();
        foreach (var line in Table.Split('\n').Skip(2))
        {
            var row = line.Split('|', StringSplitOptions.TrimEntries)[1..^1];
            for (var column = 0; column < Columns.Length; column++)
            {
                cells.Add(row[0], Columns[column], row[column + 1]);
            }
        }

        return cells;
    }

    public static TheoryData<GameOperation> Operations() => [.. Enum.GetValues<GameOperation>()];

    private static bool IsPlayers(GameOperation operation) => operation is EnterScore or CorrectScore or Arrange;

    private static GameCaller CallerFor(GameOperation operation) => IsPlayers(operation) ? GameCaller.Player(true) : GameCaller.Manager;

    private static string Say(GameAnswer answer) => answer.Verdict switch
    {
        GameVerdict.Permitted => "ok",
        GameVerdict.AlreadySo => "no-op",
        GameVerdict.NotYours => "not yours",
        _ => answer.Refusal!.Value.OnTheWire(),
    };

    [Theory]
    [MemberData(nameof(Cells))]
    public void Each_operation_in_each_state_is_permitted_already_so_or_refused_by_one_order(string state, GameOperation operation, string says) =>
        Assert.Equal(says, Say(GameRules.For(operation, States[state], CallerFor(operation))));

    [Fact]
    public void The_table_has_every_operation_and_every_state() =>
        Assert.Equal(Enum.GetValues<GameOperation>().Length * States.Count, Cells().Count);

    [Fact]
    public void A_side_asked_about_the_Score_answers_it_first_where_it_could_have_changed_it()
    {
        foreach (var state in States.Values)
        {
            var otherwise = GameRules.For(CorrectScore, state, GameCaller.Player(true));
            var asked = GameRules.For(CorrectScore, state, GameCaller.Player(true, mustAnswer: true));
            Assert.Equal(otherwise == GameAnswer.Permitted ? GameAnswer.Refused(RefusalCode.ScoreToAnswer) : otherwise, asked);
        }
    }

    [Theory]
    [MemberData(nameof(Operations))]
    public void Someone_it_isnt_for_is_told_so_before_anything_about_the_Game(GameOperation operation)
    {
        // A Manager who doesn't play, for a Player's operation; a Player who doesn't run the League, for a Manager's.
        var other = IsPlayers(operation) ? new GameCaller(PlaysInIt: false, RunsLeague: true) : new GameCaller(PlaysInIt: true, RunsLeague: false);
        foreach (var state in States.Values.SelectMany(state => new[] { state, state with { SideWithdrawn = true } }))
        {
            Assert.Equal(GameAnswer.NotYours, GameRules.For(operation, state, other));
            Assert.Equal(GameAnswer.NotYours, GameRules.For(operation, state, new GameCaller(PlaysInIt: false, RunsLeague: false)));
            // Someone who both plays and runs the League is answered as the operation's own caller.
            Assert.Equal(GameRules.For(operation, state, CallerFor(operation)), GameRules.For(operation, state, new GameCaller(PlaysInIt: true, RunsLeague: true)));
        }
    }

    [Theory]
    [InlineData("no Score, open", "side-withdrawn")]
    [InlineData("scored, open", "already-scored")]
    [InlineData("not played, open", "not-played")]
    [InlineData("no Score, closed", "side-withdrawn")]
    [InlineData("scored, closed", "already-scored")]
    [InlineData("not played, closed", "not-played")]
    public void A_Game_with_a_withdrawn_Side_isnt_arranged_said_after_its_own_state_and_before_its_Stages(string state, string says) =>
        Assert.Equal(says, Say(GameRules.For(Arrange, States[state] with { SideWithdrawn = true }, GameCaller.Player(true))));

    [Theory]
    [MemberData(nameof(Operations))]
    public void A_withdrawn_Side_changes_nothing_else_so_a_Score_from_before_still_goes_in(GameOperation operation)
    {
        if (operation is Arrange)
        {
            return;
        }

        foreach (var state in States.Values)
        {
            Assert.Equal(GameRules.For(operation, state, CallerFor(operation)), GameRules.For(operation, state with { SideWithdrawn = true }, CallerFor(operation)));
        }
    }
}
