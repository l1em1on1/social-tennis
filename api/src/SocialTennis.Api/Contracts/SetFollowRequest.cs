using FluentValidation;

namespace SocialTennis.Api.Contracts;

/// <summary>A Social's and a coaching session's alike.</summary>
public record SetFollowRequest(bool? Following)
{
    public sealed class Validator : AbstractValidator<SetFollowRequest>
    {
        public Validator() =>
            RuleFor(request => request.Following).NotNull().WithMessage("Say whether to follow it.").OverridePropertyName("following");
    }
}
