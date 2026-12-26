using SocialTennis.Api.Authentication;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Games;

public static class GamesEndpoints
{
    /// <summary>
    /// A route with no policy asks in its handler: a 404 to anyone who can't see the Game, and a refusal to someone who
    /// can, but may not do this to it.
    /// </summary>
    public static IEndpointRouteBuilder MapGamesEndpoints(this IEndpointRouteBuilder app)
    {
        var game = app.MapGroup("/games/{gameId:guid}");

        // Each of the writes below names its refusals in the contract (ADR-0017), in GameRules' order, then the
        // version check's.
        game.MapGet("", GetGame.HandleAsync)
            .WithName(nameof(GetGame));

        // These name the Acting Player in the route.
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
                RefusalCode.ScoreToAnswer,
                RefusalCode.ScoreChanged)
            .WithName(nameof(CorrectScore));

        asPlayer.MapPut("/score/confirmed", ConfirmScore.HandleAsync)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal(
                RefusalCode.NotPlayed,
                RefusalCode.NotScored,
                RefusalCode.StageClosed,
                RefusalCode.NothingToAnswer,
                RefusalCode.ScoreChanged)
            .WithName(nameof(ConfirmScore));

        asPlayer.MapPut("/score/query", QueryScore.HandleAsync)
            .ValidatesBody<QueryScoreRequest, QueryScoreRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal(
                RefusalCode.NotPlayed,
                RefusalCode.NotScored,
                RefusalCode.StageClosed,
                RefusalCode.NothingToAnswer,
                RefusalCode.ScoreChanged)
            .WithName(nameof(QueryScore));

        asPlayer.MapPut("/score/query/accepted", AcceptScore.HandleAsync)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal(
                RefusalCode.NotPlayed,
                RefusalCode.NotScored,
                RefusalCode.StageClosed,
                RefusalCode.NothingToAnswer,
                RefusalCode.ScoreChanged)
            .WithName(nameof(AcceptScore));

        game.MapPut("/score/override", OverrideScore.HandleAsync)
            .RequireAuthorization(Policies.LeagueManager)
            .ValidatesBody<OverrideScoreRequest, OverrideScoreRequest.Validator>()
            .ProducesRefusal(
                RefusalCode.NotPlayed,
                RefusalCode.NotScored,
                RefusalCode.ScoreChanged)
            .WithName(nameof(OverrideScore));

        asPlayer.MapPut("/date", ArrangeGame.HandleAsync)
            .ValidatesBody<ArrangeGameRequest, ArrangeGameRequest.Validator>()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesRefusal(
                RefusalCode.NotPlayed,
                RefusalCode.AlreadyScored,
                RefusalCode.SideWithdrawn,
                RefusalCode.StageClosed)
            .WithName(nameof(ArrangeGame));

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
