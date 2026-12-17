using SocialTennis.Api.Authentication;

namespace SocialTennis.Api.Features.PastResults;

public static class PastResultsEndpoints
{
    /// <summary>
    /// A Club's Past results, its games from before it used the app, which its Rating counts (see CONTEXT.md): an
    /// Admin's to upload, save and remove.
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
            .WithName(nameof(SavePastResults));

        group.MapDelete("/{uploadId:guid}", RemovePastResults.HandleAsync)
            .RequireAuthorization(Policies.Admin)
            .WithName(nameof(RemovePastResults));

        return app;
    }
}
