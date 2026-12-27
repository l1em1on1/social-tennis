using FluentValidation;

namespace SocialTennis.Api.Features.Coaching.Contracts;

public record AddCoachRequest(string Name, string Email, string? About = null) : ICoachDetails
{
    public sealed class Validator : AbstractValidator<AddCoachRequest>
    {
        public Validator() => CoachingRules.Coach(this);
    }
}
