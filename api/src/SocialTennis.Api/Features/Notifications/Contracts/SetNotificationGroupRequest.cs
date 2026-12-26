using FluentValidation;

namespace SocialTennis.Api.Features.Notifications.Contracts;

public record SetNotificationGroupRequest(bool? On)
{
    public sealed class Validator : AbstractValidator<SetNotificationGroupRequest>
    {
        public Validator() =>
            RuleFor(request => request.On).NotNull().WithMessage("Say whether these notifications are on.").OverridePropertyName("on");
    }
}
