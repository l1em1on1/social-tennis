using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Contracts;

/// <summary>
/// A ProblemDetails with the rule's code as its type (ADR-0017). Title and detail say which rule, for a developer: the
/// web has the words members read.
/// </summary>
public static class Refusals
{
    public static ProblemHttpResult Conflict(RefusalCode code, string title, string? detail = null) =>
        Problem(StatusCodes.Status409Conflict, code, title, detail);

    public static ProblemHttpResult Forbidden(RefusalCode code, string title, string? detail = null) =>
        Problem(StatusCodes.Status403Forbidden, code, title, detail);

    private static ProblemHttpResult Problem(int status, RefusalCode code, string title, string? detail) =>
        TypedResults.Problem(statusCode: status, type: code.OnTheWire(), title: title, detail: detail);
}
