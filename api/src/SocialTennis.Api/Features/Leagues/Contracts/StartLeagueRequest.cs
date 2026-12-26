using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// What the Manager saw happen to everyone: if the League has changed since, the start is refused rather than leave out
/// or remove someone they didn't see.
/// </summary>
public record StartLeagueRequest(
    IReadOnlyList<Guid> Ladder,
    IReadOnlyList<int> Divisions,
    IReadOnlyList<Guid> LeftOut,
    IReadOnlyList<Guid> Removed)
{
    public sealed class Validator : AbstractValidator<StartLeagueRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Ladder)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .WithMessage("The ladder is required.")
                .Must(ladder => ladder.Count >= 2)
                .WithMessage("A ladder needs at least two Competitors.")
                .OverridePropertyName("ladder");
            RuleFor(request => request.Divisions)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .WithMessage("Say how the ladder splits into Divisions.")
                .Must(divisions => divisions.Count > 0 && divisions.All(size => size >= League.MinDivisionSize))
                .WithMessage($"A Division needs at least {League.MinDivisionSize} Teams.")
                .OverridePropertyName("divisions");
            RuleFor(request => request)
                // Summed as long: an int Sum is checked and would throw on sizes near int.MaxValue.
                .Must(request => request.Divisions.Sum(size => (long)size) == request.Ladder.Count)
                .When(request => request.Ladder is not null && request.Divisions is not null)
                .WithMessage("The Divisions hold the whole ladder, each Team once.")
                .OverridePropertyName("divisions");
            RuleFor(request => request.LeftOut)
                .NotNull()
                .WithMessage("Say who is left out, even if nobody is.")
                .OverridePropertyName("leftOut");
            RuleFor(request => request.Removed)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .WithMessage("Say who is removed, even if nobody is.")
                .Must(removed => removed.Distinct().Count() == removed.Count)
                .WithMessage("Each Player is listed once.")
                .OverridePropertyName("removed");
            RuleFor(request => request)
                .Must(request => request.Ladder.Concat(request.LeftOut).Distinct().Count() == request.Ladder.Count + request.LeftOut.Count)
                .When(request => request.Ladder is not null && request.LeftOut is not null)
                .WithMessage("Each Team is placed once, or left out.")
                .OverridePropertyName("ladder");
        }
    }
}
