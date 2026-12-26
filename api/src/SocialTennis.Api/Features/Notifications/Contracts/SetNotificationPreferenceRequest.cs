using FluentValidation;

namespace SocialTennis.Api.Features.Notifications.Contracts;

public record SetNotificationPreferenceRequest(bool? On)
{
    public sealed class Validator : AbstractValidator<SetNotificationPreferenceRequest>
    {
        public Validator() =>
            RuleFor(request => request.On).NotNull().WithMessage("Say whether notifications are on.").OverridePropertyName("on");
    }
}
