using SocialTennis.Api.Authentication;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Socials;

public static class SocialsEndpoints
{
    /// <summary>
    /// Socials (#15, ADR-0038): a Club's weekly series and their weeks. A Club's members, Social managers and managers
    /// see them; its Social managers create them and run those they create or are given, and its managers run them
    /// all and say who else does. A week is named by its date, in the Club's time zone (ADR-0016).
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

        // Who runs it: a manager of its Club to say, as for a League (#220).
        social.MapPut("/managers/{userId:guid}", AssignSocialManager.HandleAsync)
            .RequireAuthorization(Policies.SocialClubManager)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithName(nameof(AssignSocialManager));

        social.MapDelete("/managers/{userId:guid}", UnassignSocialManager.HandleAsync)
            .RequireAuthorization(Policies.SocialClubManager)
            .WithName(nameof(UnassignSocialManager));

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

        return app;
    }
}
