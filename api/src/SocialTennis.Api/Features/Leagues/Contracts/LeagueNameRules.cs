using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

internal static class LeagueNameRules
{
    public static void LeagueName<T>(this IRuleBuilderInitial<T, string> rule) =>
        rule.Cascade(CascadeMode.Stop)
            .Must(name => !string.IsNullOrWhiteSpace(name))
            .WithProblem(new FieldProblem(FieldErrorCode.NameMissing, "A name is required."))
            .Must(name => name.Trim().Length <= League.NameMaxLength)
            .WithProblem(new FieldProblem(FieldErrorCode.NameTooLong, $"A name can be at most {League.NameMaxLength} characters.", League.NameMaxLength))
            .Must(TextRules.HasNoControlCharacters)
            .WithProblem(TextRules.ControlCharacters)
            .OverridePropertyName("name");
}
