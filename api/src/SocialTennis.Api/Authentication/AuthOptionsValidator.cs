using Microsoft.Extensions.Options;

namespace SocialTennis.Api.Authentication;

/// <summary>
/// At startup, so a host with a setting that can't work fails to start, and not at the first sign-in.
/// </summary>
public sealed class AuthOptionsValidator : IValidateOptions<AuthOptions>
{
    public ValidateOptionsResult Validate(string? name, AuthOptions options) =>
        options.Problem() is { } problem ? ValidateOptionsResult.Fail(problem) : ValidateOptionsResult.Success;
}
