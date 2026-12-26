using FluentValidation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record DecideWithdrawalRequest(bool? Accept)
{
    public sealed class Validator : AbstractValidator<DecideWithdrawalRequest>
    {
        public Validator() =>
            RuleFor(request => request.Accept).NotNull().WithMessage("Say whether to accept or decline.").OverridePropertyName("accept");
    }
}
