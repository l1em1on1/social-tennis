using FluentValidation;
using SocialTennis.Api.Authentication;

namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <param name="Email">Who the Player is: the address they will sign in with.</param>
public record ClaimUnclaimedPlayerRequest(string Email)
{
    public sealed class Validator : AbstractValidator<ClaimUnclaimedPlayerRequest>
    {
        public Validator() => RuleFor(request => request.Email).ValidEmailAddress();
    }
}
