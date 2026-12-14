using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A guest the manager adds to a week's list, by name.</summary>
/// <param name="Rating">For the draw while the Club uses the typed Rating; 1 if none is given, as for a new Player (ADR-0007).</param>
/// <param name="Level">
/// For the draw while the Club uses the worked-out Rating, 1 to 5: they count at its start, or at Level 1's with none
/// (ADR-0044).
/// </param>
public record AddGuestToSocialListRequest(string Name, int? Rating = null, int? Level = null)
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
            RuleFor(request => request.Rating)
                .Must(rating => rating is null or (>= Player.MinRating and <= Player.MaxRating))
                .WithMessage($"A rating is between {Player.MinRating} and {Player.MaxRating}.")
                .OverridePropertyName("rating");
            RuleFor(request => request.Level)
                .Must(level => level is null or (>= Player.MinLevel and <= Player.MaxLevel))
                .WithMessage($"A level is between {Player.MinLevel} and {Player.MaxLevel}.")
                .OverridePropertyName("level");
        }
    }
}
