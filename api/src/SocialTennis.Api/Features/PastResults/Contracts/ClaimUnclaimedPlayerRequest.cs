using FluentValidation;
using SocialTennis.Api.Authentication;

namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>Email is the address they will sign in with.</summary>
public record ClaimUnclaimedPlayerRequest(string Email)
{
    public sealed class Validator : AbstractValidator<ClaimUnclaimedPlayerRequest>
    {
        public Validator() => RuleFor(request => request.Email).ValidEmailAddress();
    }
}
