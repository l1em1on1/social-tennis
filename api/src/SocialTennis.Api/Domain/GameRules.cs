namespace SocialTennis.Api.Domain;

/// <summary>What may be done to a League Game's result or arrangement (#289): by a Player in it, or by someone who runs its League.</summary>
public enum GameOperation
{
    /// <summary>A Player in the Game enters its Score (#38).</summary>
    EnterScore,

    /// <summary>A Player in the Game corrects its Score (#38).</summary>
    CorrectScore,

    /// <summary>A Player in the Game sets its Date and Court (#9).</summary>
    Arrange,

    /// <summary>A Manager records the Score nobody entered (#10).</summary>
    RecordScore,

    /// <summary>A Manager overrides its Score (#38).</summary>
    OverrideScore,

    /// <summary>A Manager marks it not played (#10).</summary>
    MarkNotPlayed,

    /// <summary>A Manager undoes marking it not played (#10).</summary>
    UndoNotPlayed,
}

/// <summary>A Game as <see cref="GameRules"/> sees it, read under its League's results lock.</summary>
/// <param name="Scored">It has a Score.</param>
/// <param name="NotPlayed">A Manager marked it not played (CONTEXT.md, Void).</param>
/// <param name="StageClosed">Its Stage has closed.</param>
/// <param name="SideWithdrawn">A Team on one of its Sides has withdrawn from the League (#21).</param>
public readonly record struct GameState(bool Scored, bool NotPlayed, bool StageClosed, bool SideWithdrawn);

/// <summary>Who asks.</summary>
/// <param name="PlaysInIt">They act as a Player who plays in the Game (<see cref="GameLineup.Plays"/>).</param>
/// <param name="RunsLeague">They run its League.</param>
public readonly record struct GameCaller(bool PlaysInIt, bool RunsLeague)
{
    /// <summary>A caller on a Player's route: whether they run the League changes nothing a Player may do.</summary>
    public static GameCaller Player(bool playsInIt) => new(playsInIt, RunsLeague: false);

    /// <summary>A caller the route's manager policy let through (ADR-0017): whether they play changes nothing a Manager may do.</summary>
    public static GameCaller Manager { get; } = new(PlaysInIt: false, RunsLeague: true);
}

/// <summary>What <see cref="GameRules.For"/> says.</summary>
public enum GameVerdict
{
    /// <summary>Go ahead and write.</summary>
    Permitted,

    /// <summary>It's so already: the write would change nothing, and answers as if it had.</summary>
    AlreadySo,

    /// <summary>
    /// Not theirs to do: a Player not in the Game (403 <c>not-in-game</c>), or someone who doesn't run the League
    /// (the route's manager policy answers before the handler runs).
    /// </summary>
    NotYours,

    /// <summary>Not now: the Game's state forbids it, a 409 with the <see cref="GameAnswer.Refusal"/> type.</summary>
    Refused,
}

/// <summary>What <see cref="GameRules.For"/> says to one operation.</summary>
/// <param name="Refusal">For <see cref="GameVerdict.Refused"/>, its stable <c>type</c> (<see cref="GameRefusal"/>, ADR-0017).</param>
public readonly record struct GameAnswer(GameVerdict Verdict, string? Refusal = null)
{
    public static GameAnswer Permitted { get; } = new(GameVerdict.Permitted);

    public static GameAnswer AlreadySo { get; } = new(GameVerdict.AlreadySo);

    public static GameAnswer NotYours { get; } = new(GameVerdict.NotYours);

    public static GameAnswer Refused(string type) => new(GameVerdict.Refused, type);
}

/// <summary>The stable <c>type</c> of each 409 <see cref="GameRules"/> gives (ADR-0017).</summary>
public static class GameRefusal
{
    public const string NotPlayed = "not-played";

    public const string AlreadyScored = "already-scored";

    public const string NotScored = "not-scored";

    public const string SideWithdrawn = "side-withdrawn";

    public const string StageClosed = "stage-closed";
}

/// <summary>
/// What may happen to a League Game, and if not, why (#289): one rule for the seven writes to its result or
/// arrangement, which each ask it before they write. Pure, so it is unit-tested cell by cell.
/// </summary>
/// <remarks>
/// When several refusals apply, one order (ADR-0017, amended 2026-12-05): the Game's own state before its Stage's,
/// most specific first.
/// <list type="number">
/// <item>Not theirs to do: a Player not in the Game, or someone who doesn't run the League.</item>
/// <item><c>not-played</c>.</item>
/// <item><c>already-scored</c> or <c>not-scored</c>.</item>
/// <item><c>side-withdrawn</c>: arranging only. A Score from a Game played before the Withdrawal was accepted still goes in.</item>
/// <item><c>stage-closed</c>. A Manager overrides a Score whatever the Stage.</item>
/// </list>
/// Already so comes after every refusal: marking a Game not played again, or undoing it on one that isn't.
/// </remarks>
public static class GameRules
{
    /// <summary>Permitted, already so, not theirs, or the refusal.</summary>
    public static GameAnswer For(GameOperation operation, GameState state, GameCaller caller)
    {
        var managers = operation is GameOperation.RecordScore or GameOperation.OverrideScore
            or GameOperation.MarkNotPlayed or GameOperation.UndoNotPlayed;
        if (!(managers ? caller.RunsLeague : caller.PlaysInIt))
        {
            return GameAnswer.NotYours;
        }

        return operation switch
        {
            GameOperation.EnterScore or GameOperation.RecordScore => state switch
            {
                { NotPlayed: true } => GameAnswer.Refused(GameRefusal.NotPlayed),
                { Scored: true } => GameAnswer.Refused(GameRefusal.AlreadyScored),
                { StageClosed: true } => GameAnswer.Refused(GameRefusal.StageClosed),
                _ => GameAnswer.Permitted,
            },
            GameOperation.CorrectScore => state switch
            {
                { NotPlayed: true } => GameAnswer.Refused(GameRefusal.NotPlayed),
                { Scored: false } => GameAnswer.Refused(GameRefusal.NotScored),
                { StageClosed: true } => GameAnswer.Refused(GameRefusal.StageClosed),
                _ => GameAnswer.Permitted,
            },
            GameOperation.OverrideScore => state switch
            {
                { NotPlayed: true } => GameAnswer.Refused(GameRefusal.NotPlayed),
                { Scored: false } => GameAnswer.Refused(GameRefusal.NotScored),
                _ => GameAnswer.Permitted,
            },
            GameOperation.Arrange => state switch
            {
                { NotPlayed: true } => GameAnswer.Refused(GameRefusal.NotPlayed),
                { Scored: true } => GameAnswer.Refused(GameRefusal.AlreadyScored),
                { SideWithdrawn: true } => GameAnswer.Refused(GameRefusal.SideWithdrawn),
                { StageClosed: true } => GameAnswer.Refused(GameRefusal.StageClosed),
                _ => GameAnswer.Permitted,
            },
            GameOperation.MarkNotPlayed => state switch
            {
                { Scored: true } => GameAnswer.Refused(GameRefusal.AlreadyScored),
                { StageClosed: true } => GameAnswer.Refused(GameRefusal.StageClosed),
                { NotPlayed: true } => GameAnswer.AlreadySo,
                _ => GameAnswer.Permitted,
            },
            GameOperation.UndoNotPlayed => state switch
            {
                { StageClosed: true } => GameAnswer.Refused(GameRefusal.StageClosed),
                { NotPlayed: false } => GameAnswer.AlreadySo,
                _ => GameAnswer.Permitted,
            },
            _ => throw new ArgumentOutOfRangeException(nameof(operation), operation, null),
        };
    }
}
