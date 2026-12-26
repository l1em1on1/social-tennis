using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Courts and places are the draw's own numbers, from 1. PlacesVersion is the round's as the players were picked, or
/// the draw's for a round it hasn't yet: a 409 once its holders have changed, rather than a game saved under someone
/// else's name.
/// </summary>
public record AddSocialGameRequest(
    int Round, int Court, IReadOnlyList<int> Side1, IReadOnlyList<int> Side2, int Side1Games, int Side2Games, int PlacesVersion)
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
                .Must(side => side.Count is 1 or 2 && side.All(place => place > 0))
                .WithMessage("Pick one or two players for this side.")
                .OverridePropertyName("side1");
            RuleFor(request => request.Side2)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .WithMessage("Pick who played on this side.")
                .Must((request, side) => side.Count == request.Side1?.Count && side.All(place => place > 0))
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
