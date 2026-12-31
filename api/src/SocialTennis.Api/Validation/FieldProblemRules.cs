using FluentValidation;
using FluentValidation.Results;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Validation;

public static class FieldProblemRules
{
    /// <summary>The rule's message and code. One with a message alone is <see cref="FieldErrorCode.Invalid"/>.</summary>
    public static IRuleBuilderOptions<T, TProperty> WithProblem<T, TProperty>(
        this IRuleBuilderOptions<T, TProperty> rule, FieldProblem problem) =>
        rule.WithMessage(problem.Message).WithState(_ => problem);

    public static FieldProblem ProblemOf(ValidationFailure failure) =>
        failure.CustomState as FieldProblem ?? new FieldProblem(FieldErrorCode.Invalid, failure.ErrorMessage);
}
