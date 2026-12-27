using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Coaching.Contracts;

public record ReplyToCoachingWeekRequest(SocialAnswer Answer)
{
    public sealed class Validator : AbstractValidator<ReplyToCoachingWeekRequest>
    {
        // A number binds to any value of the enum's type, so it is checked here.
        public Validator() => RuleFor(request => request.Answer).IsInEnum().OverridePropertyName("answer");
    }
}
