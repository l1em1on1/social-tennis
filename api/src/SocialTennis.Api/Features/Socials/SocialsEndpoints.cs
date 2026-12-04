using SocialTennis.Api.Authentication;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Socials;

public static class SocialsEndpoints
{
    /// <summary>
    /// Socials (#15, ADR-0038): a Club's weekly series and their weeks. A Club's members, Social managers and managers
    /// see them; its Social managers create them and run those they create or are given, and its managers run them
    /// all. Who else runs one, its managers and the Club's say (#341). A week is named by its date, in the Club's time
    /// zone (ADR-0016).
    /// </summary>
    public static IEndpointRouteBuilder MapSocialsEndpoints(this IEndpointRouteBuilder app)
    {
        // The 409s are declared by hand: a ProblemHttpResult in a Results<> union
        // carries no status of its own for the OpenAPI document.
        var club = app.MapGroup("/clubs/{clubId:guid}/socials");

        club.MapGet("", GetClubSocials.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .WithName(nameof(GetClubSocials));

        club.MapPost("", CreateSocial.HandleAsync)
            .RequireAuthorization(Policies.SocialCreator)
            .ValidatesBody<CreateSocialRequest, CreateSocialRequest.Validator>()
            .WithName(nameof(CreateSocial));

        var social = app.MapGroup("/socials/{socialId:guid}");

        social.MapGet("", GetSocial.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .WithName(nameof(GetSocial));

        social.MapPut("", UpdateSocial.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<UpdateSocialRequest, UpdateSocialRequest.Validator>()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(UpdateSocial));

        social.MapPost("/end", EndSocial.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .WithName(nameof(EndSocial));

        // Who runs it: a manager of its Club to say, or its own managers (#341), each from its Social managers.
        social.MapPut("/managers/{userId:guid}", AssignSocialManager.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(AssignSocialManager));

        social.MapDelete("/managers/{userId:guid}", UnassignSocialManager.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(UnassignSocialManager));

        // Whom it could be given to (#341): its Club's Social managers who don't run it yet.
        social.MapGet("/addable-managers", GetSocialAddableManagers.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .WithName(nameof(GetSocialAddableManagers));

        // Its weeks: to come, or past, a page at a time; and one, by its date.
        social.MapGet("/sessions", GetSocialSessions.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .WithName(nameof(GetSocialSessions));

        social.MapGet("/sessions/{date:datetime}", GetSocialSession.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .WithName(nameof(GetSocialSession));

        social.MapPut("/sessions/{date:datetime}", UpdateSocialSession.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<UpdateSocialSessionRequest, UpdateSocialSessionRequest.Validator>()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(UpdateSocialSession));

        social.MapPut("/sessions/{date:datetime}/cancelled", CancelSocialSession.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(CancelSocialSession));

        social.MapDelete("/sessions/{date:datetime}/cancelled", UncancelSocialSession.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(UncancelSocialSession));

        social.MapPut("/sessions/{date:datetime}/open", OpenSocialSession.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(OpenSocialSession));

        // A Player's own reply (PR 3): one the User holds, a member of the Social's Club, which the handler checks, as
        // a League's availability does; a 404 to anyone else.
        social.MapPut("/sessions/{date:datetime}/replies/{playerId:guid}", ReplyToSocialSession.HandleAsync)
            .ValidatesBody<ReplyToSocialSessionRequest, ReplyToSocialSessionRequest.Validator>()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(ReplyToSocialSession));

        // A week's list, its manager's: whom they could add, its order, a member or a guest added, anyone taken off.
        social.MapGet("/sessions/{date:datetime}/addable-players", GetSocialAddablePlayers.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .WithName(nameof(GetSocialAddablePlayers));

        social.MapPut("/sessions/{date:datetime}/list", ReorderSocialList.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<ReorderSocialListRequest, ReorderSocialListRequest.Validator>()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(ReorderSocialList));

        social.MapPut("/sessions/{date:datetime}/list/players/{playerId:guid}", AddPlayerToSocialList.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(AddPlayerToSocialList));

        social.MapPost("/sessions/{date:datetime}/list/guests", AddGuestToSocialList.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<AddGuestToSocialListRequest, AddGuestToSocialListRequest.Validator>()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(AddGuestToSocialList));

        social.MapDelete("/sessions/{date:datetime}/list/{entryId:guid}", RemoveFromSocialList.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(RemoveFromSocialList));

        // A week's draw (#16), its manager's: made or made again, taken away, two places swapped in a round, someone
        // waiting given a place in every round. Read with the week.
        social.MapPut("/sessions/{date:datetime}/draw", MakeSocialDraw.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(MakeSocialDraw));

        social.MapDelete("/sessions/{date:datetime}/draw", RemoveSocialDraw.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(RemoveSocialDraw));

        social.MapPost("/sessions/{date:datetime}/draw/rounds/{round:int}/swaps", SwapInSocialDraw.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<SwapInSocialDrawRequest, SwapInSocialDrawRequest.Validator>()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(SwapInSocialDraw));

        social.MapPut("/sessions/{date:datetime}/draw/places/{place:int}", GiveSocialDrawPlace.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<GiveSocialDrawPlaceRequest, GiveSocialDrawPlaceRequest.Validator>()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(GiveSocialDrawPlace));

        // Scores (#16, PR 7), where the week keeps them: anyone in a game, or whoever runs the Social, which the handler
        // asks (a 403 to anyone else who sees the Social).
        social.MapPut("/sessions/{date:datetime}/games/{gameId:guid}/score", ScoreSocialGame.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .ValidatesBody<ScoreSocialGameRequest, ScoreSocialGameRequest.Validator>()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(ScoreSocialGame));

        // In the river, a game added with its score, by picking its players: the same.
        social.MapPost("/sessions/{date:datetime}/games", AddSocialGame.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .ValidatesBody<AddSocialGameRequest, AddSocialGameRequest.Validator>()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(AddSocialGame));

        return app;
    }
}
