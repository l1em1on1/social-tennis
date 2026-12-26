using System.Globalization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;
using SocialTennis.Api.Access;

namespace SocialTennis.Api.OpenApi;

/// <summary>
/// These answers come from the authorization middleware, not from a handler's Results&lt;&gt; union, so nothing would
/// otherwise put them in the document, or the generated client (ADR-0017). Derived from the same metadata the
/// middleware reads, so the document can't disagree with the behaviour.
/// </summary>
internal sealed class AuthorizationResponseTransformer : IOpenApiOperationTransformer
{
    private const string ProblemSchemaId = nameof(ProblemDetails);

    public async Task TransformAsync(
        OpenApiOperation operation,
        OpenApiOperationTransformerContext context,
        CancellationToken cancellationToken)
    {
        var metadata = context.Description.ActionDescriptor.EndpointMetadata;
        if (metadata.OfType<IAllowAnonymous>().Any())
        {
            return;
        }

        // Generated the way the framework generates every other schema, and
        // registered once, so each answer is a $ref to the same component
        // (ASP.NET Core docs, "generating OpenApiSchemas in transformers").
        var document = context.Document;
        if (document?.Components?.Schemas?.ContainsKey(ProblemSchemaId) != true)
        {
            var schema = await context.GetOrCreateSchemaAsync(typeof(ProblemDetails), null, cancellationToken);
            document?.AddComponent(ProblemSchemaId, schema);
        }

        Declare(operation, document, StatusCodes.Status401Unauthorized, "Unauthorized");
        if (metadata.OfType<IAuthorizeData>().Any(authorize => authorize.Policy is not null))
        {
            Declare(operation, document, StatusCodes.Status403Forbidden, "Forbidden");
        }

        if (metadata.OfType<IAuthorizeData>().Any(authorize => AccessServiceCollectionExtensions.Hides(authorize.Policy)))
        {
            Declare(operation, document, StatusCodes.Status404NotFound, "Not Found");
        }
    }

    private static void Declare(OpenApiOperation operation, OpenApiDocument? document, int status, string description)
    {
        operation.Responses ??= [];
        operation.Responses.TryAdd(
            status.ToString(CultureInfo.InvariantCulture),
            new OpenApiResponse
            {
                Description = description,
                Content = new Dictionary<string, OpenApiMediaType>
                {
                    ["application/problem+json"] = new()
                    {
                        Schema = new OpenApiSchemaReference(ProblemSchemaId, document),
                    },
                },
            });
    }
}
