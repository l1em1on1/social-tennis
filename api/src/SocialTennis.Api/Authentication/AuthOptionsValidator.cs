using Microsoft.Extensions.Options;

namespace SocialTennis.Api.Authentication;

/// <summary>
/// Checks the Auth section at startup (<see cref="OptionsBuilderExtensions.ValidateOnStart{TOptions}"/>), so a host
/// with a setting that can't work fails to start, naming it, and not at the first sign-in.
/// </summary>
public sealed class AuthOptionsValidator : IValidateOptions<AuthOptions>
{
    public ValidateOptionsResult Validate(string? name, AuthOptions options) =>
        options.Problem() is { } problem ? ValidateOptionsResult.Fail(problem) : ValidateOptionsResult.Success;
}
