using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>Version is the one a correction was read with (ADR-0018). None enters the first score.</summary>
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
