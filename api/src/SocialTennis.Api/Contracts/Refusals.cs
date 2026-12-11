using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Contracts;

/// <summary>The answer to a request a rule refuses (ADR-0017): a ProblemDetails, with the rule's code as its type.</summary>
public static class Refusals
{
    /// <summary>The state of things forbids it: a 409.</summary>
    public static ProblemHttpResult Conflict(RefusalCode code, string title, string? detail = null) =>
        Problem(StatusCodes.Status409Conflict, code, title, detail);

    /// <summary>It isn't theirs to do: a 403.</summary>
    public static ProblemHttpResult Forbidden(RefusalCode code, string title, string? detail = null) =>
        Problem(StatusCodes.Status403Forbidden, code, title, detail);

    private static ProblemHttpResult Problem(int status, RefusalCode code, string title, string? detail) =>
        TypedResults.Problem(statusCode: status, type: code.OnTheWire(), title: title, detail: detail);
}
