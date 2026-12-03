using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A Player's reply to a week of a Social (#15): In, Maybe or Out.</summary>
/// <param name="HappyToPlaySingles">Only where the week has singles. Out leaves it unticked.</param>
public record ReplyToSocialSessionRequest(SocialAnswer Answer, bool HappyToPlaySingles = false)
{
    public sealed class Validator : AbstractValidator<ReplyToSocialSessionRequest>
    {
        // A number binds to any value of the enum's type, so it is checked here (#109).
        public Validator() =>
            RuleFor(request => request.Answer)
                .IsInEnum()
                .WithMessage("Pick in, maybe or out.")
                .OverridePropertyName("answer");
    }
}
