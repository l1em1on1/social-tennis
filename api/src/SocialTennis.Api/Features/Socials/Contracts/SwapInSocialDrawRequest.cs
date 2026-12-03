using FluentValidation;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>Two places in the draw to swap in one round (#16): on any court, either of them empty or not.</summary>
public record SwapInSocialDrawRequest(int First, int Second)
{
    public sealed class Validator : AbstractValidator<SwapInSocialDrawRequest>
    {
        public Validator()
        {
            RuleFor(request => request.First)
                .GreaterThan(0)
                .WithMessage("Pick a place in the draw.")
                .OverridePropertyName("first");
            RuleFor(request => request.Second)
                .Cascade(CascadeMode.Stop)
                .GreaterThan(0)
                .WithMessage("Pick a place in the draw.")
                .NotEqual(request => request.First)
                .WithMessage("Pick two different places to swap.")
                .OverridePropertyName("second");
        }
    }
}
