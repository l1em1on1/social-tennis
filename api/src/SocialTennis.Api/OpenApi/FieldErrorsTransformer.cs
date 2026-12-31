using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;
using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.OpenApi;

/// <summary>
/// A problem's extensions aren't in its type, so nothing else would put a field's codes in the document, or the
/// generated client (ASP.NET Core docs, "Support for generating OpenApiSchemas in transformers").
/// </summary>
internal sealed class FieldErrorsTransformer : IOpenApiSchemaTransformer
{
    public async Task TransformAsync(OpenApiSchema schema, OpenApiSchemaTransformerContext context, CancellationToken cancellationToken)
    {
        if (context.JsonTypeInfo.Type != typeof(HttpValidationProblemDetails))
        {
            return;
        }

        var fieldError = await context.GetOrCreateSchemaAsync(typeof(FieldError), null, cancellationToken);
        context.Document?.AddComponent(nameof(FieldError), fieldError);
        schema.Properties ??= new Dictionary<string, IOpenApiSchema>();
        schema.Properties[FieldErrors.Extension] = new OpenApiSchema
        {
            Type = JsonSchemaType.Object,
            AdditionalProperties = new OpenApiSchema
            {
                Type = JsonSchemaType.Array,
                Items = fieldError,
            },
        };
    }
}
