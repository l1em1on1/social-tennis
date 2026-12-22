using FluentValidation;

namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>Which Notifications the User has seen.</summary>
/// <param name="Through">When the newest one they were shown was sent. Required.</param>
public record MarkNotificationsReadRequest(DateTimeOffset? Through)
{
    public sealed class Validator : AbstractValidator<MarkNotificationsReadRequest>
    {
        public Validator() =>
            RuleFor(request => request.Through).NotNull().WithMessage("Say which notifications were seen.").OverridePropertyName("through");
    }
}
