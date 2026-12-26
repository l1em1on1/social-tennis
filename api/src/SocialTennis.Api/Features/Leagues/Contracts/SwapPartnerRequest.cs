using FluentValidation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record SwapPartnerRequest(Guid LeavingPlayerId, Guid NewPlayerId)
{
    public sealed class Validator : AbstractValidator<SwapPartnerRequest>
    {
        public Validator()
        {
            RuleFor(request => request.LeavingPlayerId).NotEmpty().WithMessage("Say which Player leaves.").OverridePropertyName("leavingPlayerId");
            RuleFor(request => request.NewPlayerId).NotEmpty().WithMessage("Say who the new partner is.").OverridePropertyName("newPlayerId");
        }
    }
}
