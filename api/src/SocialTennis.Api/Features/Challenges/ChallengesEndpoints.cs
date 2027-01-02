using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Challenges;

public static class ChallengesEndpoints
{
    /// <summary>No route has a policy: each asks in its handler, a 404 to anyone without a Player in it.</summary>
    public static IEndpointRouteBuilder MapChallengesEndpoints(this IEndpointRouteBuilder app)
    {
        var inClub = app.MapGroup("/clubs/{clubId:guid}/players/{playerId:guid}");

        inClub.MapGet("/challenge-candidates", GetChallengeCandidates.HandleAsync)
            .WithName(nameof(GetChallengeCandidates));

        inClub.MapPost("/challenges", CreateChallenge.HandleAsync)
            .ValidatesBody<CreateChallengeRequest, CreateChallengeRequest.Validator>()
            .ProducesRefusal(RefusalCode.SamePlayerTwice, RefusalCode.NotAClubMember, RefusalCode.TooManyChallenges)
            .WithName(nameof(CreateChallenge));

        app.MapGet("/players/{playerId:guid}/challenges", GetPlayerChallenges.HandleAsync)
            .WithName(nameof(GetPlayerChallenges));

        var challenge = app.MapGroup("/challenges/{challengeId:guid}");

        challenge.MapGet("", GetChallenge.HandleAsync)
            .WithName(nameof(GetChallenge));

        var asPlayer = challenge.MapGroup("/players/{playerId:guid}");

        asPlayer.MapPut("/accepted", AcceptChallenge.HandleAsync)
            .ProducesRefusal(RefusalCode.ChallengeOver)
            .WithName(nameof(AcceptChallenge));

        asPlayer.MapPut("/declined", DeclineChallenge.HandleAsync)
            .ProducesRefusal(RefusalCode.ChallengeOver, RefusalCode.ChallengeAccepted)
            .WithName(nameof(DeclineChallenge));

        asPlayer.MapPut("/date", ArrangeChallenge.HandleAsync)
            .ValidatesBody<ArrangeChallengeRequest, ArrangeChallengeRequest.Validator>()
            .ProducesRefusal(RefusalCode.ChallengeOver)
            .WithName(nameof(ArrangeChallenge));

        asPlayer.MapPut("/cancelled", CancelChallenge.HandleAsync)
            .ProducesRefusal(RefusalCode.ChallengeOver)
            .WithName(nameof(CancelChallenge));

        return app;
    }
}
