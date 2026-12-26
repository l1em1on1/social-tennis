using FluentValidation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record SetSubstitutesAllowedRequest(bool? Allowed)
{
    public sealed class Validator : AbstractValidator<SetSubstitutesAllowedRequest>
    {
        public Validator() =>
            RuleFor(request => request.Allowed).NotNull().WithMessage("Say whether Substitutes are allowed.").OverridePropertyName("allowed");
    }
}
