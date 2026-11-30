using FluentValidation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>Whether a League allows Substitutes (#11), as its Manager decides.</summary>
/// <param name="Allowed">True allows them, false stops new or changed ones. Required: left out is a 400, never a no.</param>
public record SetSubstitutesAllowedRequest(bool? Allowed)
{
    public sealed class Validator : AbstractValidator<SetSubstitutesAllowedRequest>
    {
        public Validator() =>
            RuleFor(request => request.Allowed).NotNull().WithMessage("Say whether Substitutes are allowed.").OverridePropertyName("allowed");
    }
}
