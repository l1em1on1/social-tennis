using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games;

public static class GameRefusals
{
    public static ProblemHttpResult Of(GameAnswer answer) => answer switch
    {
        { Verdict: GameVerdict.NotYours } => Refusals.Forbidden(RefusalCode.NotInGame, "The Player isn't in the game."),
        { Refusal: { } code } => Of(code),
        _ => throw new ArgumentException($"Not a refusal: {answer}.", nameof(answer)),
    };

    public static ProblemHttpResult Of(RefusalCode code) => Refusals.Conflict(code, code switch
    {
        RefusalCode.NotPlayed => "The game is marked as not played.",
        RefusalCode.AlreadyScored => "The game has a score.",
        RefusalCode.NotScored => "The game has no score.",
        RefusalCode.SideWithdrawn => "A side has withdrawn from the League.",
        RefusalCode.StageClosed => "The game's Stage has closed.",
        RefusalCode.ScoreToAnswer => "The other side's score is waiting for this side's answer.",
        _ => throw new ArgumentException($"Not a refusal of a Game: {code}.", nameof(code)),
    });
}
