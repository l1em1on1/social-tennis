using System.Globalization;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.OpenApi;

namespace SocialTennis.Api.OpenApi;

public static class ProblemTypesExtensions
{
    /// <summary>
    /// Declares a ProblemDetails response, as <c>ProducesProblem</c> does, and names the stable <c>type</c>s it may
    /// carry (ADR-0017) in its description, so they reach the contract and the generated TS client:
    /// "Conflict: already-scored, not-played".
    /// </summary>
    /// <remarks>
    /// An OpenAPI response says its status and body, not which values a field of the body takes, so the description
    /// is where they go. It is set by an operation transformer on the one endpoint (ASP.NET Core docs, "Customize
    /// OpenAPI documents": <c>AddOpenApiOperationTransformer</c>, the replacement for <c>WithOpenApi</c>).
    /// </remarks>
    public static RouteHandlerBuilder ProducesProblemTypes(this RouteHandlerBuilder builder, int statusCode, params string[] types) =>
        builder
            .ProducesProblem(statusCode)
            .AddOpenApiOperationTransformer((operation, context, cancellationToken) =>
            {
                if (operation.Responses?.GetValueOrDefault(statusCode.ToString(CultureInfo.InvariantCulture)) is OpenApiResponse response)
                {
                    response.Description = $"{ReasonPhrases.GetReasonPhrase(statusCode)}: {string.Join(", ", types)}";
                }

                return Task.CompletedTask;
            });
}
