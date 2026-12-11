using System.Globalization;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.OpenApi;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.OpenApi;

public static class ProducesRefusalExtensions
{
    private const int Status = StatusCodes.Status409Conflict;

    /// <summary>
    /// Declares a 409 (<see cref="RefusalProblem"/>), and names the codes it may carry, if any are given, in its
    /// description: "Conflict: already-scored, not-played".
    /// </summary>
    /// <remarks>
    /// An OpenAPI response says its status and body, not which values a field of the body takes, so the description
    /// is where they go. It is set by an operation transformer on the one endpoint (ASP.NET Core docs, "Customize
    /// OpenAPI documents": <c>AddOpenApiOperationTransformer</c>, the replacement for <c>WithOpenApi</c>).
    /// </remarks>
    public static RouteHandlerBuilder ProducesRefusal(this RouteHandlerBuilder builder, params RefusalCode[] codes)
    {
        builder.Produces<RefusalProblem>(Status, "application/problem+json");
        return codes.Length == 0 ? builder : builder.AddOpenApiOperationTransformer((operation, context, cancellationToken) =>
        {
            if (operation.Responses?.GetValueOrDefault(Status.ToString(CultureInfo.InvariantCulture)) is OpenApiResponse response)
            {
                response.Description = $"{ReasonPhrases.GetReasonPhrase(Status)}: {string.Join(", ", codes.Select(code => code.OnTheWire()))}";
            }

            return Task.CompletedTask;
        });
    }
}
