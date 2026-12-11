using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>
/// The one rule for a join code in a request, shared by opening the link and asking
/// through it. Any other code is answered as an unknown one: a 404.
/// </summary>
internal static class JoinCodeRules
{
    public static void JoinCode<T>(this IRuleBuilderInitial<T, string> rule) =>
        rule.Cascade(CascadeMode.Stop)
            .NotEmpty()
            .WithMessage("A join code is required.")
            .MaximumLength(Club.JoinCodeLength)
            .WithMessage($"A join code is {Club.JoinCodeLength} characters.")
            .OverridePropertyName("code");
}
