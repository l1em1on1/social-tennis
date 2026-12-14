using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A guest the manager adds to a week's list, by name.</summary>
/// <param name="Level">For the draw, 1 to 5: they count at its start, or at Level 1's with none (ADR-0044).</param>
public record AddGuestToSocialListRequest(string Name, int? Level = null)
{
    public sealed class Validator : AbstractValidator<AddGuestToSocialListRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Name)
                .Cascade(CascadeMode.Stop)
                .Must(name => !string.IsNullOrWhiteSpace(name))
                .WithMessage("Give the guest a name.")
                .Must(name => name.Trim().Length <= SocialReply.GuestNameMaxLength)
                .WithMessage($"A name can be at most {SocialReply.GuestNameMaxLength} characters.")
                .Must(TextRules.HasNoControlCharacters)
                .WithMessage(TextRules.ControlCharacterMessage)
                .OverridePropertyName("name");
            RuleFor(request => request.Level)
                .Must(level => level is null or (>= Player.MinLevel and <= Player.MaxLevel))
                .WithMessage($"A level is between {Player.MinLevel} and {Player.MaxLevel}.")
                .OverridePropertyName("level");
        }
    }
}
