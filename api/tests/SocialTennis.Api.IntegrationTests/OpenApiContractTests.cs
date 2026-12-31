using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// These test the generated OpenAPI document, the input the TypeScript client is built from, so a violation is caught
/// however it was produced in C#.
/// </summary>
public class OpenApiContractTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly string[] HttpVerbs =
        ["get", "put", "post", "delete", "patch", "head", "options", "trace"];

    private async Task<JsonDocument> GetDocumentAsync()
    {
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/openapi/v1.json");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return JsonDocument.Parse(await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task OpenApi_document_is_served()
    {
        using var document = await GetDocumentAsync();

        Assert.True(document.RootElement.GetProperty("paths").TryGetProperty("/clubs", out _));
    }

    /// <summary>
    /// ADR-0010: a list endpoint returns an envelope, never a bare array. This is the only thing enforcing that rule:
    /// nothing stops a new handler returning a list directly.
    /// </summary>
    [Fact]
    public async Task No_endpoint_returns_a_bare_array()
    {
        using var document = await GetDocumentAsync();

        var offenders = new List<string>();

        foreach (var path in document.RootElement.GetProperty("paths").EnumerateObject())
        {
            foreach (var operation in path.Value.EnumerateObject())
            {
                if (!HttpVerbs.Contains(operation.Name) ||
                    !operation.Value.TryGetProperty("responses", out var responses))
                {
                    continue;
                }

                foreach (var response in responses.EnumerateObject())
                {
                    if (!response.Name.StartsWith('2') ||
                        !response.Value.TryGetProperty("content", out var content) ||
                        !content.TryGetProperty("application/json", out var json) ||
                        !json.TryGetProperty("schema", out var schema) ||
                        !IsArray(schema))
                    {
                        continue;
                    }

                    offenders.Add($"{operation.Name.ToUpperInvariant()} {path.Name} -> {response.Name}");
                }
            }
        }

        Assert.True(
            offenders.Count == 0,
            $"These responses are a bare array; wrap each in an envelope (ADR-0010): {string.Join(", ", offenders)}");
    }

    [Fact]
    public async Task A_validation_problem_carries_every_field_error_code()
    {
        using var document = await GetDocumentAsync();
        var schemas = document.RootElement.GetProperty("components").GetProperty("schemas");

        var codes = schemas.GetProperty("HttpValidationProblemDetails").GetProperty("properties").GetProperty("codes");

        Assert.Equal(
            "#/components/schemas/FieldError",
            codes.GetProperty("additionalProperties").GetProperty("items").GetProperty("$ref").GetString());
        Assert.Equal(
            Enum.GetNames<FieldErrorCode>().Select(JsonNamingPolicy.KebabCaseLower.ConvertName),
            schemas.GetProperty("FieldError").GetProperty("properties").GetProperty("code").GetProperty("enum").EnumerateArray().Select(code => code.GetString()));
    }

    /// <summary>
    /// ADR-0017: the API denies by default, which the fallback policy (Access/AccessServiceCollectionExtensions.cs)
    /// enforces. Making a new endpoint anonymous is a visible, reviewed edit to this list. Authorization runs before
    /// model binding, so an empty request with a placeholder id is enough to reach it.
    /// </summary>
    private static readonly string[] AnonymousOperations =
    [
        "POST /auth/magic-link",
        "POST /auth/sessions",
        "POST /auth/sessions/code",
    ];

    [Fact]
    public async Task Every_operation_outside_the_anonymous_list_requires_a_session()
    {
        using var document = await GetDocumentAsync();
        using var client = factory.CreateClient();

        var open = new List<string>();
        var undeclared = new List<string>();

        foreach (var path in document.RootElement.GetProperty("paths").EnumerateObject())
        {
            foreach (var operation in path.Value.EnumerateObject())
            {
                var name = $"{operation.Name.ToUpperInvariant()} {path.Name}";
                if (!HttpVerbs.Contains(operation.Name) || AnonymousOperations.Contains(name))
                {
                    continue;
                }

                if (!operation.Value.GetProperty("responses").TryGetProperty("401", out _))
                {
                    undeclared.Add(name);
                }

                var url = System.Text.RegularExpressions.Regex.Replace(
                    path.Name, @"\{[^}]+\}", Guid.Empty.ToString());
                using var request = new HttpRequestMessage(new HttpMethod(operation.Name), url);
                using var response = await client.SendAsync(request);
                if (response.StatusCode != HttpStatusCode.Unauthorized)
                {
                    open.Add($"{name} -> {(int)response.StatusCode}");
                }
            }
        }

        Assert.True(open.Count == 0, $"These answered an anonymous call: {string.Join(", ", open)}");
        Assert.True(undeclared.Count == 0, $"These don't declare their 401: {string.Join(", ", undeclared)}");
    }

    /// <summary>ADR-0017: a 409 says which rule refused, by a code the contract carries.</summary>
    [Fact]
    public async Task Every_409_is_a_refusal_with_a_code()
    {
        using var document = await GetDocumentAsync();

        var conflicts = document.RootElement.GetProperty("paths").EnumerateObject()
            .SelectMany(path => path.Value.EnumerateObject()
                .Where(operation => HttpVerbs.Contains(operation.Name) && operation.Value.GetProperty("responses").TryGetProperty("409", out _))
                .Select(operation => (
                    Name: $"{operation.Name.ToUpperInvariant()} {path.Name}",
                    Schema: operation.Value.GetProperty("responses").GetProperty("409").GetProperty("content")
                        .GetProperty("application/problem+json").GetProperty("schema").GetRawText())))
            .ToList();

        Assert.NotEmpty(conflicts);
        Assert.All(conflicts, conflict => Assert.True(
            conflict.Schema.Contains("#/components/schemas/RefusalProblem"),
            $"{conflict.Name} declares a 409 that isn't a refusal: use ProducesRefusal."));
    }

    /// <summary>So the client's type is a number, never a number or a string.</summary>
    [Fact]
    public async Task No_number_is_also_a_string()
    {
        using var document = await GetDocumentAsync();

        var mixed = Descendants(document.RootElement)
            .Where(element => element.ValueKind == JsonValueKind.Object
                && element.TryGetProperty("type", out var type)
                && type.ValueKind == JsonValueKind.Array
                && type.EnumerateArray().Any(t => t.ValueEquals("integer") || t.ValueEquals("number"))
                && type.EnumerateArray().Any(t => t.ValueEquals("string")))
            .Select(element => element.GetRawText())
            .ToList();

        Assert.True(mixed.Count == 0, $"These numbers also accept a string: {string.Join(", ", mixed)}");
    }

    private static IEnumerable<JsonElement> Descendants(JsonElement element)
    {
        yield return element;
        IEnumerable<JsonElement> children = element.ValueKind switch
        {
            JsonValueKind.Object => element.EnumerateObject().Select(property => property.Value),
            JsonValueKind.Array => element.EnumerateArray(),
            _ => [],
        };
        foreach (var descendant in children.SelectMany(Descendants))
        {
            yield return descendant;
        }
    }

    // OpenAPI 3.1 permits "type" to be either a string or an array of strings,
    // and .NET emits both forms.
    private static bool IsArray(JsonElement schema) =>
        schema.TryGetProperty("type", out var type) && type.ValueKind switch
        {
            JsonValueKind.String => type.ValueEquals("array"),
            JsonValueKind.Array => type.EnumerateArray().Any(t => t.ValueEquals("array")),
            _ => false,
        };
}
