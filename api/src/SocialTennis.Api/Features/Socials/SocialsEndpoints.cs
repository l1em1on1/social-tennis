using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Socials;

public static class SocialsEndpoints
{
    /// <summary>A week is named by its date, in the Club's time zone (ADR-0016).</summary>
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

        club.MapDelete("/{socialId:guid}", DeleteSocial.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .WithName(nameof(DeleteSocial));

        // The signed-in User's own Clubs' Socials, so no policy.
        app.MapGet("/socials", GetMemberSocials.HandleAsync)
            .WithName(nameof(GetMemberSocials));

        var social = app.MapGroup("/socials/{socialId:guid}");

        social.MapGet("", GetSocial.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .WithName(nameof(GetSocial));

        social.MapPut("", UpdateSocial.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<UpdateSocialRequest, UpdateSocialRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(UpdateSocial));

        social.MapPost("/end", EndSocial.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .WithName(nameof(EndSocial));

        // The policy checks they see the Social, and the handler that they hold the Player: a 404 to anyone else.
        social.MapPut("/followers/{playerId:guid}", SetSocialFollow.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .ValidatesBody<SetFollowRequest, SetFollowRequest.Validator>()
            .WithName(nameof(SetSocialFollow));

        social.MapPut("/managers/{userId:guid}", AssignSocialManager.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesRefusal()
            .WithName(nameof(AssignSocialManager));

        social.MapDelete("/managers/{userId:guid}", UnassignSocialManager.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesRefusal()
            .WithName(nameof(UnassignSocialManager));

        social.MapGet("/addable-managers", GetSocialAddableManagers.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .WithName(nameof(GetSocialAddableManagers));

        social.MapGet("/invitations", GetSocialInvitations.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .WithName(nameof(GetSocialInvitations));

        social.MapPut("/invitations/{playerId:guid}", InviteToSocial.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .WithName(nameof(InviteToSocial));

        social.MapDelete("/invitations/{playerId:guid}", UninviteFromSocial.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .WithName(nameof(UninviteFromSocial));

        social.MapGet("/stats", GetSocialStats.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .WithName(nameof(GetSocialStats));

        social.MapGet("/sessions", GetSocialSessions.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .WithName(nameof(GetSocialSessions));

        social.MapGet("/sessions/{date:datetime}", GetSocialSession.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .WithName(nameof(GetSocialSession));

        social.MapPut("/sessions/{date:datetime}", UpdateSocialSession.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<UpdateSocialSessionRequest, UpdateSocialSessionRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(UpdateSocialSession));

        social.MapPut("/sessions/{date:datetime}/cancelled", CancelSocialSession.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesRefusal()
            .WithName(nameof(CancelSocialSession));

        social.MapDelete("/sessions/{date:datetime}/cancelled", UncancelSocialSession.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesRefusal()
            .WithName(nameof(UncancelSocialSession));

        social.MapPut("/sessions/{date:datetime}/open", OpenSocialSession.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesRefusal()
            .WithName(nameof(OpenSocialSession));

        social.MapPost("/sessions/{date:datetime}/calls", CallForPlayers.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesRefusal()
            .WithName(nameof(CallForPlayers));

        // The handler checks the User holds the Player: a 404 to anyone else.
        social.MapPut("/sessions/{date:datetime}/replies/{playerId:guid}", ReplyToSocialSession.HandleAsync)
            .ValidatesBody<ReplyToSocialSessionRequest, ReplyToSocialSessionRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(ReplyToSocialSession));

        social.MapGet("/sessions/{date:datetime}/addable-players", GetSocialAddablePlayers.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .WithName(nameof(GetSocialAddablePlayers));

        social.MapGet("/sessions/{date:datetime}/other-replies", GetSocialOtherReplies.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .WithName(nameof(GetSocialOtherReplies));

        social.MapPut("/sessions/{date:datetime}/list", ReorderSocialList.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<ReorderSocialListRequest, ReorderSocialListRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(ReorderSocialList));

        social.MapPut("/sessions/{date:datetime}/list/players/{playerId:guid}", AddPlayerToSocialList.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesRefusal()
            .WithName(nameof(AddPlayerToSocialList));

        social.MapPost("/sessions/{date:datetime}/list/guests", AddGuestToSocialList.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<AddGuestToSocialListRequest, AddGuestToSocialListRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(AddGuestToSocialList));

        social.MapDelete("/sessions/{date:datetime}/list/{entryId:guid}", RemoveFromSocialList.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesRefusal()
            .WithName(nameof(RemoveFromSocialList));

        social.MapPut("/sessions/{date:datetime}/draw", MakeSocialDraw.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesRefusal()
            .WithName(nameof(MakeSocialDraw));

        social.MapDelete("/sessions/{date:datetime}/draw", RemoveSocialDraw.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ProducesRefusal()
            .WithName(nameof(RemoveSocialDraw));

        social.MapPost("/sessions/{date:datetime}/draw/rounds/{round:int}/swaps", SwapInSocialDraw.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<SwapInSocialDrawRequest, SwapInSocialDrawRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(SwapInSocialDraw));

        social.MapPut("/sessions/{date:datetime}/draw/places/{place:int}", GiveSocialDrawPlace.HandleAsync)
            .RequireAuthorization(Policies.SocialManager)
            .ValidatesBody<GiveSocialDrawPlaceRequest, GiveSocialDrawPlaceRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(GiveSocialDrawPlace));

        // The handler checks the caller is in the game or runs the Social: a 403 to anyone else who sees it.
        social.MapPut("/sessions/{date:datetime}/games/{gameId:guid}/score", ScoreSocialGame.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .ValidatesBody<ScoreSocialGameRequest, ScoreSocialGameRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(ScoreSocialGame));

        // The same check in the handler: only someone in the game, or who runs the Social, adds it.
        social.MapPost("/sessions/{date:datetime}/games", AddSocialGame.HandleAsync)
            .RequireAuthorization(Policies.SocialViewer)
            .ValidatesBody<AddSocialGameRequest, AddSocialGameRequest.Validator>()
            .ProducesRefusal()
            .WithName(nameof(AddSocialGame));

        return app;
    }
}
