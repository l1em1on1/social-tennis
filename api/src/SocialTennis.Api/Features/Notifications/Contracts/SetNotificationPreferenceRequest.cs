using FluentValidation;

namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>The signed-in User's notification switch, as they set it (#22).</summary>
/// <param name="On">True to get notifications, false for none. Required: left out is a 400, never an off.</param>
public record SetNotificationPreferenceRequest(bool? On)
{
    public sealed class Validator : AbstractValidator<SetNotificationPreferenceRequest>
    {
        public Validator() =>
            RuleFor(request => request.On).NotNull().WithMessage("Say whether notifications are on.").OverridePropertyName("on");
    }
}
