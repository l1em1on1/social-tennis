using SocialTennis.Api.Authentication;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Auth;

public static class AuthEndpoints
{
    /// <summary>
    /// The feature's routing table: every route, verb, filter, and policy for
    /// /auth in one readable block. Endpoint classes hold only their handler, so
    /// what the HTTP surface looks like is answered here rather than by opening
    /// four files.
    /// </summary>
    /// <remarks>
    /// Registration is explicit rather than assembly-scanned: handlers are plain
    /// statics with no marker interface, so a scan could only match on method
    /// name and signature and a rename would fail silently at runtime. Passing
    /// HandleAsync as a method group is compiler-checked.
    /// </remarks>
    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        // The API denies by default (ADR-0017), so only the exceptions are
        // marked: requesting and redeeming a link or its code are necessarily anonymous.
        var group = app.MapGroup("/auth");

        group.MapPost("/magic-link", RequestMagicLink.HandleAsync)
            .AllowAnonymous()
            .ValidatesBody<MagicLinkRequest, MagicLinkRequest.Validator>()
            .RequireRateLimiting(AuthOptions.MagicLinkRateLimitPolicy)
            .ProducesProblem(StatusCodes.Status429TooManyRequests)
            // Declared by hand: a ProblemHttpResult in a Results<> union
            // carries no status of its own for the OpenAPI document.
            .ProducesProblem(StatusCodes.Status503ServiceUnavailable)
            .WithName(nameof(RequestMagicLink));

        // The 401 here is the handler's answer to a bad token, not the
        // authorization middleware's, and a Results<> union doesn't describe
        // UnauthorizedHttpResult — so it is declared by hand. A problem,
        // because UseStatusCodePages gives the bodiless result a body.
        group.MapPost("/sessions", RedeemMagicLink.HandleAsync)
            .AllowAnonymous()
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .WithName(nameof(RedeemMagicLink));

        group.MapPost("/sessions/code", RedeemSignInCode.HandleAsync)
            .AllowAnonymous()
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .WithName(nameof(RedeemSignInCode));

        group.MapGet("/me", GetCurrentUser.HandleAsync)
            .WithName(nameof(GetCurrentUser));

        group.MapDelete("/sessions/current", Logout.HandleAsync)
            .WithName(nameof(Logout));

        return app;
    }
}
