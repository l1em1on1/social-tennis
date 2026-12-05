using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// A game played in the river, added with its score by picking its players (#16, PR 7): for a score entered after the
/// night, when the round the app would work out isn't there, or isn't what was played.
/// </summary>
/// <param name="Round">The round it was played in, from 1.</param>
/// <param name="Court">The draw's number for the court it was played on, from 1.</param>
/// <param name="Side1">
/// One side, by the draw's places as their holders held them in that round: two on a doubles court, one on a singles
/// court. A round with a score has its own holders (<see cref="SocialDrawRound.Places"/>); another, the draw's now.
/// </param>
/// <param name="Side2">The other side, as many.</param>
/// <param name="Side1Games">The games side 1 won.</param>
/// <param name="Side2Games">The games side 2 won.</param>
/// <param name="PlacesVersion">
/// The round's <see cref="SocialDrawRound.PlacesVersion"/> as the players were picked, or the draw's
/// (<see cref="SocialSessionDraw.PlacesVersion"/>) for a round it hasn't yet. A round's holders changed since, by the list
/// or by its first score keeping new ones, are a 409 <c>draw-changed</c> rather than a game saved under someone else's
/// name (#349 review).
/// </param>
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
