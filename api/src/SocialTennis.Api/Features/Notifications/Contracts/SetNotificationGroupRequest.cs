using FluentValidation;

namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>The switch for one group of the signed-in User's notifications, as they set it.</summary>
/// <param name="On">True to get the group's, false for none of them. Required: left out is a 400, never an off.</param>
public record SetNotificationGroupRequest(bool? On)
{
    public sealed class Validator : AbstractValidator<SetNotificationGroupRequest>
    {
        public Validator() =>
            RuleFor(request => request.On).NotNull().WithMessage("Say whether these notifications are on.").OverridePropertyName("on");
    }
}
