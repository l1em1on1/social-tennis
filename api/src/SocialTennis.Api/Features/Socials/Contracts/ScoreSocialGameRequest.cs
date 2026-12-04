using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A game's score (#16, PR 7): the games each side won, side 1's first, as the draw shows its sides.</summary>
/// <param name="Version">
/// To correct a score: the version it was read with (ADR-0018). None to enter the first; if one went in meanwhile, the
/// entry is refused unless it says the same.
/// </param>
public record ScoreSocialGameRequest(int Side1, int Side2, uint? Version = null)
{
    public sealed class Validator : AbstractValidator<ScoreSocialGameRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Side1)
                .InclusiveBetween(0, SocialGame.MaxGames)
                .WithMessage($"Games are a number from 0 to {SocialGame.MaxGames}.")
                .OverridePropertyName("side1");
            RuleFor(request => request.Side2)
                .InclusiveBetween(0, SocialGame.MaxGames)
                .WithMessage($"Games are a number from 0 to {SocialGame.MaxGames}.")
                .OverridePropertyName("side2");
        }
    }
}
