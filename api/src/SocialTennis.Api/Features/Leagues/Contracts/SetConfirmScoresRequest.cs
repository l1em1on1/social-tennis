using FluentValidation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record SetConfirmScoresRequest(bool? Confirm)
{
    public sealed class Validator : AbstractValidator<SetConfirmScoresRequest>
    {
        public Validator() =>
            RuleFor(request => request.Confirm).NotNull().WithMessage("Say whether the other side confirms each Score.").OverridePropertyName("confirm");
    }
}
