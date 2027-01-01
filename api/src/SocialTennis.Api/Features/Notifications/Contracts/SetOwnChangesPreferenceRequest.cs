using FluentValidation;

namespace SocialTennis.Api.Features.Notifications.Contracts;

public record SetOwnChangesPreferenceRequest(bool? On)
{
    public sealed class Validator : AbstractValidator<SetOwnChangesPreferenceRequest>
    {
        public Validator() =>
            RuleFor(request => request.On).NotNull().WithMessage("Say whether to tell you of your own changes.").OverridePropertyName("on");
    }
}
