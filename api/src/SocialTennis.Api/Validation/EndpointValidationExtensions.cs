using FluentValidation;

namespace SocialTennis.Api.Validation;

public static class EndpointValidationExtensions
{
    /// <summary>
    /// The two halves are inseparable: validation lives in a filter, so the 400 isn't inferred from the return type,
    /// and without the metadata the generated client silently stops knowing it exists. Naming the validator at the call
    /// site means a contract with no matching validator doesn't build.
    /// </summary>
    public static RouteHandlerBuilder ValidatesBody<TRequest, TValidator>(
        this RouteHandlerBuilder builder)
        where TRequest : class
        where TValidator : AbstractValidator<TRequest>, new() =>
        builder
            .AddEndpointFilter<ValidationFilter<TRequest, TValidator>>()
            .ProducesValidationProblem();
}
