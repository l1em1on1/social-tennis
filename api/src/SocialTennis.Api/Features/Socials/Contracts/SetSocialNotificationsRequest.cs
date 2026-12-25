using FluentValidation;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One Social's own switch for the signed-in User's notifications, as they set it.</summary>
/// <param name="On">True to be told when a week opens for replies, or needs players, false not to be. Required: left out is a 400, never an off.</param>
public record SetSocialNotificationsRequest(bool? On)
{
    public sealed class Validator : AbstractValidator<SetSocialNotificationsRequest>
    {
        public Validator() =>
            RuleFor(request => request.On).NotNull().WithMessage("Say whether these notifications are on.").OverridePropertyName("on");
    }
}
