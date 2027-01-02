using FluentValidation;

namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>MemberId is the Player of a member of the Club.</summary>
public record LinkUnclaimedPlayerRequest(Guid MemberId)
{
    public sealed class Validator : AbstractValidator<LinkUnclaimedPlayerRequest>
    {
        public Validator() =>
            RuleFor(request => request.MemberId)
                .NotEmpty()
                .WithMessage("Give the member's Player.")
                .OverridePropertyName("memberId");
    }
}
