namespace SocialTennis.Api.Domain;

public enum GameOperation
{
    EnterScore,

    CorrectScore,

    Arrange,

    RecordScore,

    OverrideScore,

    MarkNotPlayed,

    UndoNotPlayed,
}

/// <summary>Read it under the League's results lock.</summary>
public readonly record struct GameState(bool Scored, bool NotPlayed, bool StageClosed, bool SideWithdrawn);

/// <summary>MustAnswer: their side was asked about the Score, so it answers rather than changes it.</summary>
public readonly record struct GameCaller(bool PlaysInIt, bool RunsLeague, bool MustAnswer = false)
{
    /// <summary>Whether they run the League changes nothing a Player may do.</summary>
    public static GameCaller Player(bool playsInIt, bool mustAnswer = false) => new(playsInIt, RunsLeague: false, mustAnswer);

    /// <summary>
    /// The route's manager policy let them through (ADR-0017). Whether they play changes nothing a Manager may do.
    /// </summary>
    public static GameCaller Manager { get; } = new(PlaysInIt: false, RunsLeague: true);
}

public enum GameVerdict
{
    Permitted,

    /// <summary>The write would change nothing, and answers as if it had.</summary>
    AlreadySo,

    /// <summary>
    /// 403 not-in-game to a Player. The route's manager policy answers anyone who doesn't run the League before the
    /// handler runs.
    /// </summary>
    NotYours,

    /// <summary>A 409, with the <see cref="GameAnswer.Refusal"/> type.</summary>
    Refused,
}

public readonly record struct GameAnswer(GameVerdict Verdict, RefusalCode? Refusal = null)
{
    public static GameAnswer Permitted { get; } = new(GameVerdict.Permitted);

    public static GameAnswer AlreadySo { get; } = new(GameVerdict.AlreadySo);

    public static GameAnswer NotYours { get; } = new(GameVerdict.NotYours);

    public static GameAnswer Refused(RefusalCode code) => new(GameVerdict.Refused, code);
}

/// <summary>
/// One rule for the seven writes to a Game's result or arrangement, which each ask it before they write.
/// When several refusals apply, one order (ADR-0017): the Game's own state before its Stage's, most specific first.
/// Already so comes after every refusal. A Score from a Game played before a Withdrawal was accepted still goes in, and
/// a Manager overrides a Score whatever the Stage.
/// </summary>
public static class GameRules
{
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
                { NotPlayed: true } => GameAnswer.Refused(RefusalCode.NotPlayed),
                { Scored: true } => GameAnswer.Refused(RefusalCode.AlreadyScored),
                { StageClosed: true } => GameAnswer.Refused(RefusalCode.StageClosed),
                _ => GameAnswer.Permitted,
            },
            GameOperation.CorrectScore => state switch
            {
                { NotPlayed: true } => GameAnswer.Refused(RefusalCode.NotPlayed),
                { Scored: false } => GameAnswer.Refused(RefusalCode.NotScored),
                { StageClosed: true } => GameAnswer.Refused(RefusalCode.StageClosed),
                _ => caller.MustAnswer ? GameAnswer.Refused(RefusalCode.ScoreToAnswer) : GameAnswer.Permitted,
            },
            GameOperation.OverrideScore => state switch
            {
                { NotPlayed: true } => GameAnswer.Refused(RefusalCode.NotPlayed),
                { Scored: false } => GameAnswer.Refused(RefusalCode.NotScored),
                _ => GameAnswer.Permitted,
            },
            GameOperation.Arrange => state switch
            {
                { NotPlayed: true } => GameAnswer.Refused(RefusalCode.NotPlayed),
                { Scored: true } => GameAnswer.Refused(RefusalCode.AlreadyScored),
                { SideWithdrawn: true } => GameAnswer.Refused(RefusalCode.SideWithdrawn),
                { StageClosed: true } => GameAnswer.Refused(RefusalCode.StageClosed),
                _ => GameAnswer.Permitted,
            },
            GameOperation.MarkNotPlayed => state switch
            {
                { Scored: true } => GameAnswer.Refused(RefusalCode.AlreadyScored),
                { StageClosed: true } => GameAnswer.Refused(RefusalCode.StageClosed),
                { NotPlayed: true } => GameAnswer.AlreadySo,
                _ => GameAnswer.Permitted,
            },
            GameOperation.UndoNotPlayed => state switch
            {
                { StageClosed: true } => GameAnswer.Refused(RefusalCode.StageClosed),
                { NotPlayed: false } => GameAnswer.AlreadySo,
                _ => GameAnswer.Permitted,
            },
            _ => throw new ArgumentOutOfRangeException(nameof(operation), operation, null),
        };
    }
}
