using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>Nullable so that one left out is a 400, never a switch off.</summary>
public record SetClubChallengeSwitchRequest(bool? LetsChallengesCount)
{
    public sealed class Validator : AbstractValidator<SetClubChallengeSwitchRequest>
    {
        public Validator() =>
            RuleFor(request => request.LetsChallengesCount)
                .NotNull()
                .WithMessage("Say whether the club's challenges can count.")
                .OverridePropertyName("letsChallengesCount");
    }
}
