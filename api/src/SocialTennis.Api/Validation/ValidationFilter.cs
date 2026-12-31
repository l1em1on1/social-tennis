using FluentValidation;
using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Validation;

/// <summary>
/// Attach it with <see cref="EndpointValidationExtensions.ValidatesBody{TRequest, TValidator}"/>, so the 400 is
/// declared too. The validator is constructed rather than resolved: new() means it can't take dependencies, so
/// validation never touches the database (ADR-0010).
/// </summary>
public sealed class ValidationFilter<TRequest, TValidator> : IEndpointFilter
    where TRequest : class
    where TValidator : AbstractValidator<TRequest>, new()
{
    // One instance per closed generic type. A FluentValidation validator is
    // immutable once its constructor has run the RuleFor chain, so sharing it
    // across requests is safe and avoids rebuilding the rules per call.
    private static readonly TValidator Validator = new();

    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        if (context.Arguments.OfType<TRequest>().FirstOrDefault() is not { } request)
        {
            return await next(context);
        }

        var result = await Validator.ValidateAsync(request, context.HttpContext.RequestAborted);

        return result.IsValid
            ? await next(context)
            : FieldErrors.Problem(result.Errors.Select(f => KeyValuePair.Create(f.PropertyName, FieldProblemRules.ProblemOf(f))));
    }
}
