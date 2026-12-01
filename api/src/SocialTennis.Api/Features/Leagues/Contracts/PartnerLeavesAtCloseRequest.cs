using FluentValidation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>The Manager says a doubles Team's Player leaves at the close, and the Team plays on with subs till then (#21 part 4).</summary>
/// <param name="PlayerId">The Team's Player who leaves. When one of them has asked to leave, it's them.</param>
public record PartnerLeavesAtCloseRequest(Guid PlayerId)
{
    public sealed class Validator : AbstractValidator<PartnerLeavesAtCloseRequest>
    {
        public Validator() =>
            RuleFor(request => request.PlayerId).NotEmpty().WithMessage("Say which Player leaves.").OverridePropertyName("playerId");
    }
}
