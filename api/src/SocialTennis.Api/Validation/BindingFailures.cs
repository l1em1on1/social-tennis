using System.Text.Json;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Validation;

/// <summary>
/// Binding fails before any endpoint filter runs, so <see cref="ValidationFilter{TRequest, TValidator}"/> can't see it.
/// Minimal APIs throw <see cref="BadHttpRequestException"/> for it only when ThrowOnBadRequest is set, which outside
/// Development it isn't by default; left to the exception handler, it would be a 500 (ASP.NET Core docs, "Handle errors
/// in ASP.NET Core APIs", ThrowOnBadRequest).
/// </summary>
public static class BindingFailures
{
    public const string WrongTypeMessage = "This value isn't the type it should be.";

    public static IServiceCollection AddBindingFailures(this IServiceCollection services) =>
        services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = true);

    /// <summary>Inside the status code pages, so a failure that names no field still gets a problem body.</summary>
    public static IApplicationBuilder UseBindingFailures(this IApplicationBuilder app) =>
        app.Use(async (context, next) =>
        {
            try
            {
                await next(context);
            }
            catch (BadHttpRequestException failure) when (!context.Response.HasStarted)
            {
                if (FieldOf(failure) is { } field)
                {
                    await FieldErrors.Problem(field, new FieldProblem(FieldErrorCode.Invalid, WrongTypeMessage))
                        .ExecuteAsync(context);
                    return;
                }

                context.Response.StatusCode = failure.StatusCode;
            }
        });

    // System.Text.Json names where it stopped as a JSON path: "$.playerId", "$.sets[0].home". It does for broken
    // JSON too, so only a value of the wrong type names its field: broken JSON's exception wraps the reader's own,
    // a JsonException too (dotnet/runtime, ThrowHelper.ReThrowWithPath(ref ReadStack, JsonReaderException)).
    private static string? FieldOf(BadHttpRequestException failure) =>
        failure.InnerException is JsonException { Path: { } path, InnerException: not JsonException }
            && path.StartsWith("$.", StringComparison.Ordinal)
            ? path[2..]
            : null;
}
