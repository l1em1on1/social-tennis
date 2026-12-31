using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// Divisions are Team ids in their final order, top first, with the Manager's order where a tie decides who moves. The
/// next dates are null when this Stage is the League's last. Replacements are required in Foursomes; elsewhere a
/// withdrawn Team with none leaves the ladder.
/// </summary>
public record CloseStageRequest(
    IReadOnlyList<IReadOnlyList<Guid>> Divisions,
    IReadOnlyList<Guid> Joining,
    DateOnly? NextStartDate,
    DateOnly? NextEndDate,
    IReadOnlyList<CloseReplacement>? Replacements = null)
{
    public sealed class Validator : AbstractValidator<CloseStageRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Divisions)
                .NotEmpty()
                .WithMessage("Every Division, in its final order.")
                .Must(divisions => divisions is null || divisions.All(division => division is not null))
                .WithMessage("Every Division, in its final order.")
                .OverridePropertyName("divisions");
            RuleFor(request => request.Joining)
                .NotNull()
                .WithMessage("The Teams joining, or none.")
                .OverridePropertyName("joining");
            RuleFor(request => request.NextEndDate)
                .Must((request, end) => request.NextStartDate is null || end is null || end >= request.NextStartDate)
                .WithProblem(new FieldProblem(FieldErrorCode.NextStageEndsTooSoon, "The next Stage ends on or after the day it starts."))
                .Must((request, end) => (request.NextStartDate is null) == (end is null))
                .WithProblem(new FieldProblem(FieldErrorCode.NextStageHalfDated, "Give the next Stage both its dates."))
                .OverridePropertyName("nextEndDate");
            // None at all is fine: no withdrawn Team is replaced. Stop at a hole, so the second rule never sees one.
            RuleFor(request => request.Replacements)
                .Cascade(CascadeMode.Stop)
                .Must(replacements => replacements is null || replacements.All(replacement => replacement is not null))
                .WithMessage("Each replacement names the Team that has withdrawn and the Team taking its place.")
                .Must(replacements => replacements is null || replacements.DistinctBy(replacement => replacement.TeamId).Count() == replacements.Count)
                .WithProblem(new FieldProblem(FieldErrorCode.ReplacementsDontFit, "Replace each Team that has withdrawn once."))
                .OverridePropertyName("replacements");
        }
    }
}
