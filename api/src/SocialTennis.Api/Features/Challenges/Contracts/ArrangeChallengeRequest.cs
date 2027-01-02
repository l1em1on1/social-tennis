using FluentValidation;

namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>StartTime is in the Club's time zone. Court is free text, for the Players' own reference.</summary>
public record ArrangeChallengeRequest(DateOnly Date, TimeOnly? StartTime, string? Court)
{
    public sealed class Validator : AbstractValidator<ArrangeChallengeRequest>
    {
        public Validator()
        {
            RuleFor(request => request.StartTime).ChallengeStartTime();
            RuleFor(request => request.Court).ChallengeCourt();
        }
    }
}
