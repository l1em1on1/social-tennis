using FluentValidation;

namespace SocialTennis.Api.Features.Coaching.Contracts;

public record UpdateCoachRequest(string Name, string Email, string? About = null) : ICoachDetails
{
    public sealed class Validator : AbstractValidator<UpdateCoachRequest>
    {
        public Validator() => CoachingRules.Coach(this);
    }
}
