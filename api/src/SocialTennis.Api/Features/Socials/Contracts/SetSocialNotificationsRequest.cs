using FluentValidation;

namespace SocialTennis.Api.Features.Socials.Contracts;

public record SetSocialNotificationsRequest(bool? On)
{
    public sealed class Validator : AbstractValidator<SetSocialNotificationsRequest>
    {
        public Validator() =>
            RuleFor(request => request.On).NotNull().WithMessage("Say whether these notifications are on.").OverridePropertyName("on");
    }
}
