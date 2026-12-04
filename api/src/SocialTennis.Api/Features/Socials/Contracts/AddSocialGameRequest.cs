using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// A game played in the river, added with its score by picking its players (#16, PR 7): for a score entered after the
/// night, when the round the app would work out isn't there, or isn't what was played.
/// </summary>
/// <param name="Round">The round it was played in, from 1.</param>
/// <param name="Court">The draw's number for the court it was played on, from 1.</param>
/// <param name="Side1">One side, by their ids on the week's list: two on a doubles court, one on a singles court.</param>
/// <param name="Side2">The other side, as many.</param>
/// <param name="Side1Games">The games side 1 won.</param>
/// <param name="Side2Games">The games side 2 won.</param>
public record AddSocialGameRequest(int Round, int Court, IReadOnlyList<Guid> Side1, IReadOnlyList<Guid> Side2, int Side1Games, int Side2Games)
{
    public sealed class Validator : AbstractValidator<AddSocialGameRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Round)
                .GreaterThan(0)
                .WithMessage("Pick the round it was played in.")
                .OverridePropertyName("round");
            RuleFor(request => request.Court)
                .GreaterThan(0)
                .WithMessage("Pick the court it was played on.")
                .OverridePropertyName("court");
            RuleFor(request => request.Side1)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .WithMessage("Pick who played on this side.")
                .Must(side => side.Count is 1 or 2 && side.All(id => id != Guid.Empty))
                .WithMessage("Pick one or two players for this side.")
                .OverridePropertyName("side1");
            RuleFor(request => request.Side2)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .WithMessage("Pick who played on this side.")
                .Must((request, side) => side.Count == request.Side1?.Count && side.All(id => id != Guid.Empty))
                .WithMessage("Pick as many on this side as on the other.")
                .Must((request, side) => side.Concat(request.Side1 ?? []).Distinct().Count() == side.Count + (request.Side1?.Count ?? 0))
                .WithMessage("Pick each player once.")
                .OverridePropertyName("side2");
            RuleFor(request => request.Side1Games)
                .InclusiveBetween(0, SocialGame.MaxGames)
                .WithMessage($"Games are a number from 0 to {SocialGame.MaxGames}.")
                .OverridePropertyName("side1Games");
            RuleFor(request => request.Side2Games)
                .InclusiveBetween(0, SocialGame.MaxGames)
                .WithMessage($"Games are a number from 0 to {SocialGame.MaxGames}.")
                .OverridePropertyName("side2Games");
        }
    }
}
