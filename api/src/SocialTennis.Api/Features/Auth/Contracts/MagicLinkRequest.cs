using FluentValidation;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Auth.Contracts;

/// <summary>
/// Join is the code of the Club join link that sent the visitor to sign in: the emailed link carries it back to that
/// link's page. Only its shape is checked.
/// </summary>
public record MagicLinkRequest(string Email, string? Join = null)
{
    /// <summary>
    /// Shape only. Whether the address has an account is deliberately not
    /// checked — RequestMagicLink answers 202 either way (no user enumeration).
    /// </summary>
    public sealed class Validator : AbstractValidator<MagicLinkRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Email).ValidEmailAddress();
            RuleFor(request => request.Join)
                .Must(JoinCodes.IsWellFormed)
                .When(request => request.Join is not null)
                .WithMessage(JoinCodes.ShapeMessage)
                .OverridePropertyName("join");
        }
    }
}
