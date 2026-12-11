using FluentValidation;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>The rule for the code in opening a join link and asking through it: a code's shape, or a 400.</summary>
internal static class JoinCodeRules
{
    public static void JoinCode<T>(this IRuleBuilderInitial<T, string> rule) =>
        rule.Must(JoinCodes.IsWellFormed)
            .WithMessage(JoinCodes.ShapeMessage)
            .OverridePropertyName("code");
}
