using SocialTennis.Api.Authentication;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// A League Game and its Score: entered, corrected and overridden; recorded or marked not played by a Manager; and
/// who stands in for its regulars.
/// </summary>
public static class GamesEndpoints
{
    public static IEndpointRouteBuilder MapGamesEndpoints(this IEndpointRouteBuilder app)
    {
        var game = app.MapGroup("/games/{gameId:guid}");

        // Its Match screen: the League's Players in its Club, and its Managers; anyone else, a 404. It says what the
        // User may do with the Game: for each of the seven writes below that change its result or arrangement, the
        // answer the write would give, a refusal as its 409's type. Each of the seven names those types in the contract
        // (ADR-0017), in GameRules' order, then the version check's.
        game.MapGet("", GetGame.HandleAsync)
            .WithName(nameof(GetGame));

        // A Player's writes and reads name the Acting Player in the route.
        var asPlayer = game.MapGroup("/players/{playerId:guid}");

        asPlayer.MapPost("/score", SubmitScore.HandleAsync)
            .ValidatesBody<SubmitScoreRequest, SubmitScoreRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal(
                RefusalCode.NotPlayed,
                RefusalCode.AlreadyScored,
                RefusalCode.StageClosed)
            .WithName(nameof(SubmitScore));

        asPlayer.MapPut("/score", CorrectScore.HandleAsync)
            .ValidatesBody<CorrectScoreRequest, CorrectScoreRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal(
                RefusalCode.NotPlayed,
                RefusalCode.NotScored,
                RefusalCode.StageClosed,
                RefusalCode.ScoreChanged)
            .WithName(nameof(CorrectScore));

        game.MapPut("/score/override", OverrideScore.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<OverrideScoreRequest, OverrideScoreRequest.Validator>()
            .ProducesRefusal(
                RefusalCode.NotPlayed,
                RefusalCode.NotScored,
                RefusalCode.ScoreChanged)
            .WithName(nameof(OverrideScore));

        // Arranging it: a Player in the Game sets the agreed Date and notes the Court. Not once a Side has
        // withdrawn.
        asPlayer.MapPut("/date", ArrangeGame.HandleAsync)
            .ValidatesBody<ArrangeGameRequest, ArrangeGameRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal(
                RefusalCode.NotPlayed,
                RefusalCode.AlreadyScored,
                RefusalCode.SideWithdrawn,
                RefusalCode.StageClosed)
            .WithName(nameof(ArrangeGame));

        // Substitutes: a regular on the Side, or a manager of the League acting as no Player, names, changes or
        // removes who stands in for a regular until the Game has a Score; and lists who could.
        asPlayer.MapPut("/substitutes/{replacedPlayerId:guid}", NameSubstitute.HandleAsync)
            .ValidatesBody<NameSubstituteRequest, NameSubstituteRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal()
            .WithName(nameof(NameSubstitute));

        asPlayer.MapDelete("/substitutes/{replacedPlayerId:guid}", RemoveSubstitute.HandleAsync)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal()
            .WithName(nameof(RemoveSubstitute));

        asPlayer.MapGet("/substitute-candidates", GetSubstituteCandidates.HandleAsync)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal()
            .WithName(nameof(GetSubstituteCandidates));

        game.MapPut("/substitutes/{replacedPlayerId:guid}", NameSubstituteAsManager.HandleAsync)
            .ValidatesBody<NameSubstituteRequest, NameSubstituteRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal()
            .WithName(nameof(NameSubstituteAsManager));

        game.MapDelete("/substitutes/{replacedPlayerId:guid}", RemoveSubstituteAsManager.HandleAsync)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal()
            .WithName(nameof(RemoveSubstituteAsManager));

        game.MapGet("/substitute-candidates", GetSubstituteCandidatesAsManager.HandleAsync)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal()
            .WithName(nameof(GetSubstituteCandidatesAsManager));

        // Settling what holds up a Stage's close: a Manager records a Score
        // nobody entered, or marks the Game not played, and can undo that.
        game.MapPost("/score/record", RecordScore.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<RecordScoreRequest, RecordScoreRequest.Validator>()
            .ProducesRefusal(
                RefusalCode.NotPlayed,
                RefusalCode.AlreadyScored,
                RefusalCode.StageClosed)
            .WithName(nameof(RecordScore));

        game.MapPut("/not-played", VoidGame.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal(RefusalCode.AlreadyScored, RefusalCode.StageClosed)
            .WithName(nameof(VoidGame));

        game.MapDelete("/not-played", UnvoidGame.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ProducesRefusal(RefusalCode.StageClosed)
            .WithName(nameof(UnvoidGame));

        return app;
    }
}
