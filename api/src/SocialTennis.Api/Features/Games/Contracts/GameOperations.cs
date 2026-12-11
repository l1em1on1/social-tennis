using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// What the signed-in User may do with a League Game now (#289): for each write to its result or arrangement, the
/// answer <see cref="GameRules"/> gives that write. A Player's operations are answered if one of the User's Players
/// plays in the Game, a Manager's if the User runs its League; an operation they have no role for is none.
/// </summary>
/// <param name="EnterScore">Entering its Score: <c>POST /games/{gameId}/score</c>.</param>
/// <param name="CorrectScore">Correcting it: <c>PUT /games/{gameId}/score</c>.</param>
/// <param name="Arrange">Setting its Date and Court: <c>PUT /games/{gameId}/date</c>.</param>
/// <param name="RecordScore">Recording the Score nobody entered: <c>POST /games/{gameId}/score/record</c>.</param>
/// <param name="OverrideScore">Overriding its Score: <c>PUT /games/{gameId}/score/override</c>.</param>
/// <param name="MarkNotPlayed">Marking it not played: <c>PUT /games/{gameId}/not-played</c>.</param>
/// <param name="UndoNotPlayed">Undoing that: <c>DELETE /games/{gameId}/not-played</c>.</param>
public record GameOperations(
    GameOperationAnswer? EnterScore,
    GameOperationAnswer? CorrectScore,
    GameOperationAnswer? Arrange,
    GameOperationAnswer? RecordScore,
    GameOperationAnswer? OverrideScore,
    GameOperationAnswer? MarkNotPlayed,
    GameOperationAnswer? UndoNotPlayed)
{
    /// <summary>The rule's answer to each operation, about this Game and this caller.</summary>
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

    /// <summary>None for "not theirs": the operation isn't the User's to do, so the read leaves it out (#289).</summary>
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
        _ => throw new ArgumentOutOfRangeException(nameof(answer), answer, "A refusal the contract has no answer for."),
    };
}
