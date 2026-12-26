using FluentValidation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record PartnerLeavesAtCloseRequest(Guid PlayerId)
{
    public sealed class Validator : AbstractValidator<PartnerLeavesAtCloseRequest>
    {
        public Validator() =>
            RuleFor(request => request.PlayerId).NotEmpty().WithMessage("Say which Player leaves.").OverridePropertyName("playerId");
    }
}
