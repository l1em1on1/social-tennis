using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A guest the manager adds to a week's list, by name (#15).</summary>
/// <param name="Rating">For the draw; 1 if none is given, as for a new Player (ADR-0007).</param>
public record AddGuestToSocialListRequest(string Name, int? Rating = null)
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
        }
    }
}
