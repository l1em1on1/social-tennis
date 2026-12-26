using FluentValidation;

namespace SocialTennis.Api.Features.Notifications.Contracts;

public record MarkNotificationsReadRequest(DateTimeOffset? Through)
{
    public sealed class Validator : AbstractValidator<MarkNotificationsReadRequest>
    {
        public Validator() =>
            RuleFor(request => request.Through).NotNull().WithMessage("Say which notifications were seen.").OverridePropertyName("through");
    }
}
