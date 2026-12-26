using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

public record ReplyToSocialSessionRequest(SocialAnswer Answer, bool HappyToPlaySingles = false)
{
    public sealed class Validator : AbstractValidator<ReplyToSocialSessionRequest>
    {
        // A number binds to any value of the enum's type, so it is checked here.
        public Validator() =>
            RuleFor(request => request.Answer)
                .IsInEnum()
                .WithMessage("Pick in, maybe or out.")
                .OverridePropertyName("answer");
    }
}
