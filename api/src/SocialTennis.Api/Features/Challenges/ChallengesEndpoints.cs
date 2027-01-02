using SocialTennis.Api.Authentication;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Challenges;

public static class ChallengesEndpoints
{
    /// <summary>
    /// A Player's routes have no policy: each asks in its handler, a 404 to anyone without a Player in it. The Club's
    /// list has its Managers'.
    /// </summary>
    public static IEndpointRouteBuilder MapChallengesEndpoints(this IEndpointRouteBuilder app)
    {
        var inClub = app.MapGroup("/clubs/{clubId:guid}/players/{playerId:guid}");

        inClub.MapGet("/challenge-candidates", GetChallengeCandidates.HandleAsync)
            .WithName(nameof(GetChallengeCandidates));

        inClub.MapPost("/challenges", CreateChallenge.HandleAsync)
            .ValidatesBody<CreateChallengeRequest, CreateChallengeRequest.Validator>()
            .ProducesRefusal(RefusalCode.SamePlayerTwice, RefusalCode.NotAClubMember, RefusalCode.TooManyChallenges, RefusalCode.ChallengesDontCount)
            .WithName(nameof(CreateChallenge));

        app.MapGet("/players/{playerId:guid}/challenges", GetPlayerChallenges.HandleAsync)
            .WithName(nameof(GetPlayerChallenges));

        app.MapGet("/players/{playerId:guid}/challenge-results", GetPlayerChallengeResults.HandleAsync)
            .WithName(nameof(GetPlayerChallengeResults));

        app.MapGet("/clubs/{clubId:guid}/challenge-results", GetClubChallengeResults.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(GetClubChallengeResults));

        var challenge = app.MapGroup("/challenges/{challengeId:guid}");

        challenge.MapGet("", GetChallenge.HandleAsync)
            .WithName(nameof(GetChallenge));

        var asPlayer = challenge.MapGroup("/players/{playerId:guid}");

        asPlayer.MapPut("/accepted", AcceptChallenge.HandleAsync)
            .ProducesRefusal(RefusalCode.ChallengeOver, RefusalCode.GameScored)
            .WithName(nameof(AcceptChallenge));

        asPlayer.MapPut("/declined", DeclineChallenge.HandleAsync)
            .ProducesRefusal(RefusalCode.ChallengeOver, RefusalCode.GameScored, RefusalCode.ChallengeAccepted)
            .WithName(nameof(DeclineChallenge));

        asPlayer.MapPut("/date", ArrangeChallenge.HandleAsync)
            .ValidatesBody<ArrangeChallengeRequest, ArrangeChallengeRequest.Validator>()
            .ProducesRefusal(RefusalCode.ChallengeOver, RefusalCode.GameScored)
            .WithName(nameof(ArrangeChallenge));

        asPlayer.MapPut("/cancelled", CancelChallenge.HandleAsync)
            .ProducesRefusal(RefusalCode.ChallengeOver, RefusalCode.GameScored)
            .WithName(nameof(CancelChallenge));

        asPlayer.MapPut("/score", EnterChallengeScore.HandleAsync)
            .ValidatesBody<EnterChallengeScoreRequest, EnterChallengeScoreRequest.Validator>()
            .ProducesRefusal(RefusalCode.ChallengeOver, RefusalCode.ChallengeNotYet, RefusalCode.GameScored, RefusalCode.ScoreChanged)
            .WithName(nameof(EnterChallengeScore));

        asPlayer.MapPut("/score/confirmed", ConfirmChallengeScore.HandleAsync)
            .ProducesRefusal(RefusalCode.NothingToAnswer, RefusalCode.ScoreChanged)
            .WithName(nameof(ConfirmChallengeScore));

        return app;
    }
}
