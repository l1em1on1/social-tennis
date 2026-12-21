using SocialTennis.Api.Authentication;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.OpenApi;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.PastResults;

public static class PastResultsEndpoints
{
    /// <summary>
    /// A Club's Past results, its games from before it used the app, which its Rating counts (see CONTEXT.md): an
    /// Admin's to upload, save and remove; and the unclaimed Players saving makes, its managers' to give away.
    /// </summary>
    public static IEndpointRouteBuilder MapPastResultsEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/clubs/{clubId:guid}/past-results");

        group.MapGet("", GetPastResults.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .WithName(nameof(GetPastResults));

        // The file comes as a form. The API is called with a bearer token, never a cookie, so there is no request from
        // another site to forge (ASP.NET Core docs, "Prevent Cross-Site Request Forgery", DisableAntiforgery). A file over
        // twice the largest read is cut off as it's read (WithFormOptions); one between is refused with its reason.
        group.MapPost("", UploadPastResults.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .DisableAntiforgery()
            .WithFormOptions(multipartBodyLengthLimit: 2 * PastResultsWorkbook.MaxBytes)
            .WithName(nameof(UploadPastResults));

        group.MapPut("/{uploadId:guid}", SavePastResults.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .ValidatesBody<SavePastResultsRequest, SavePastResultsRequest.Validator>()
            .ProducesRefusal(RefusalCode.SharedNameNotPicked)
            .WithName(nameof(SavePastResults));

        group.MapDelete("/{uploadId:guid}", RemovePastResults.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .WithName(nameof(RemovePastResults));

        // The unclaimed Players saving makes: the Club's managers' only, to give each to the person.
        var unclaimed = app.MapGroup("/clubs/{clubId:guid}/unclaimed-players");

        unclaimed.MapGet("", GetUnclaimedPlayers.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .WithName(nameof(GetUnclaimedPlayers));

        unclaimed.MapPost("/{playerId:guid}/claim", ClaimUnclaimedPlayer.HandleAsync)
            .RequireAuthorization(Policies.ClubManager)
            .ValidatesBody<ClaimUnclaimedPlayerRequest, ClaimUnclaimedPlayerRequest.Validator>()
            .ProducesRefusal(RefusalCode.NameAlreadyHeld)
            .WithName(nameof(ClaimUnclaimedPlayer));

        return app;
    }
}
