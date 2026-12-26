using FluentValidation;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Clubs.Contracts;

internal static class JoinCodeRules
{
    public static void JoinCode<T>(this IRuleBuilderInitial<T, string> rule) =>
        rule.Must(JoinCodes.IsWellFormed)
            .WithMessage(JoinCodes.ShapeMessage)
            .OverridePropertyName("code");
}
