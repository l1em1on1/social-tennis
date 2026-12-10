using SocialTennis.Api.Authentication;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// A League Game and its Score (#38): entered, corrected and overridden; recorded or marked not played by a Manager
/// (#10); and who stands in for its regulars (#11).
/// </summary>
public static class GamesEndpoints
{
    public static IEndpointRouteBuilder MapGamesEndpoints(this IEndpointRouteBuilder app)
    {
        var game = app.MapGroup("/games/{gameId:guid}");

        // Its Match screen: the League's Players and Managers; anyone else, a 404. It says what the User may do with the
        // Game (#289): for each of the seven writes below that change its result or arrangement, the answer the write
        // would give, a refusal as its 409's type. Each of the seven names those types in the contract (ADR-0017), in
        // GameRules' order, then the version check's.
        game.MapGet("", GetGame.HandleAsync)
            .WithName(nameof(GetGame));

        // Entered by a Player who played it, for a Player the User holds.
        game.MapPost("/score", SubmitScore.HandleAsync)
            .ValidatesBody<SubmitScoreRequest, SubmitScoreRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblemTypes(
                StatusCodes.Status409Conflict,
                GameRefusal.NotPlayed,
                GameRefusal.AlreadyScored,
                GameRefusal.StageClosed)
            .WithName(nameof(SubmitScore));

        // Corrected by a Player who played it, while its Stage is open.
        game.MapPut("/score", CorrectScore.HandleAsync)
            .ValidatesBody<CorrectScoreRequest, CorrectScoreRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblemTypes(
                StatusCodes.Status409Conflict,
                GameRefusal.NotPlayed,
                GameRefusal.NotScored,
                GameRefusal.StageClosed,
                GameScores.ScoreChangedType)
            .WithName(nameof(CorrectScore));

        // Overridden by a Manager, open Stage or closed.
        game.MapPut("/score/override", OverrideScore.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<OverrideScoreRequest, OverrideScoreRequest.Validator>()
            .ProducesProblemTypes(
                StatusCodes.Status409Conflict,
                GameRefusal.NotPlayed,
                GameRefusal.NotScored,
                GameScores.ScoreChangedType)
            .WithName(nameof(OverrideScore));

        // Arranging it (#9): a Player in the Game sets the agreed Date and notes the Court. Not once a Side has
        // withdrawn (#289).
        game.MapPut("/date", ArrangeGame.HandleAsync)
            .ValidatesBody<ArrangeGameRequest, ArrangeGameRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblemTypes(
                StatusCodes.Status409Conflict,
                GameRefusal.NotPlayed,
                GameRefusal.AlreadyScored,
                GameRefusal.SideWithdrawn,
                GameRefusal.StageClosed)
            .WithName(nameof(ArrangeGame));

        // Substitutes (#11): a regular on the Side, or a manager of the League (no playerId), names, changes or
        // removes who stands in for a regular until the Game has a Score; and lists who could.
        game.MapPut("/substitutes/{replacedPlayerId:guid}", NameSubstitute.HandleAsync)
            .ValidatesBody<NameSubstituteRequest, NameSubstituteRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(NameSubstitute));

        game.MapDelete("/substitutes/{replacedPlayerId:guid}", RemoveSubstitute.HandleAsync)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(RemoveSubstitute));

        game.MapGet("/substitute-candidates", GetSubstituteCandidates.HandleAsync)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(GetSubstituteCandidates));

        // Settling what holds up a Stage's close (#10): a Manager records a Score
        // nobody entered, or marks the Game not played, and can undo that.
        game.MapPost("/score/record", RecordScore.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<RecordScoreRequest, RecordScoreRequest.Validator>()
            .ProducesProblemTypes(
                StatusCodes.Status409Conflict,
                GameRefusal.NotPlayed,
                GameRefusal.AlreadyScored,
                GameRefusal.StageClosed)
            .WithName(nameof(RecordScore));

        game.MapPut("/not-played", VoidGame.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesProblemTypes(StatusCodes.Status409Conflict, GameRefusal.AlreadyScored, GameRefusal.StageClosed)
            .WithName(nameof(VoidGame));

        game.MapDelete("/not-played", UnvoidGame.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesProblemTypes(StatusCodes.Status409Conflict, GameRefusal.StageClosed)
            .WithName(nameof(UnvoidGame));

        return app;
    }
}
