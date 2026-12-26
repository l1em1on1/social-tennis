using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// The answer <see cref="GameRules"/> gives each write now, or null for one the User has no role for.
/// </summary>
public record GameOperations(
    GameOperationAnswer? EnterScore,
    GameOperationAnswer? CorrectScore,
    GameOperationAnswer? Arrange,
    GameOperationAnswer? RecordScore,
    GameOperationAnswer? OverrideScore,
    GameOperationAnswer? MarkNotPlayed,
    GameOperationAnswer? UndoNotPlayed)
{
    public static GameOperations Of(GameState state, GameCaller caller)
    {
        GameOperationAnswer? Answer(GameOperation operation) => OnTheWire(GameRules.For(operation, state, caller));

        return new(
            Answer(GameOperation.EnterScore),
            Answer(GameOperation.CorrectScore),
            Answer(GameOperation.Arrange),
            Answer(GameOperation.RecordScore),
            Answer(GameOperation.OverrideScore),
            Answer(GameOperation.MarkNotPlayed),
            Answer(GameOperation.UndoNotPlayed));
    }

    private static GameOperationAnswer? OnTheWire(GameAnswer answer) => answer switch
    {
        { Verdict: GameVerdict.NotYours } => null,
        { Verdict: GameVerdict.Permitted } => GameOperationAnswer.Permitted,
        { Verdict: GameVerdict.AlreadySo } => GameOperationAnswer.AlreadySo,
        { Refusal: RefusalCode.NotPlayed } => GameOperationAnswer.NotPlayed,
        { Refusal: RefusalCode.AlreadyScored } => GameOperationAnswer.AlreadyScored,
        { Refusal: RefusalCode.NotScored } => GameOperationAnswer.NotScored,
        { Refusal: RefusalCode.SideWithdrawn } => GameOperationAnswer.SideWithdrawn,
        { Refusal: RefusalCode.StageClosed } => GameOperationAnswer.StageClosed,
        { Refusal: RefusalCode.ScoreToAnswer } => GameOperationAnswer.ScoreToAnswer,
        _ => throw new ArgumentOutOfRangeException(nameof(answer), answer, "A refusal the contract has no answer for."),
    };
}
