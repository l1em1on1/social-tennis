using FluentValidation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>The Manager swaps a new partner into a doubles Team in place of one of its Players (#21 part 4).</summary>
/// <param name="LeavingPlayerId">The Team's Player who leaves the League.</param>
/// <param name="NewPlayerId">The new partner: an active member of the League's Club in no Team of the League.</param>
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
