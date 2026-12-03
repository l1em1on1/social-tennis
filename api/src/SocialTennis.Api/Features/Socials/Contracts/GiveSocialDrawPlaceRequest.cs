using FluentValidation;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>Someone waiting, by their id on the week's list, to take a place in the draw for every round (#16).</summary>
public record GiveSocialDrawPlaceRequest(Guid EntryId)
{
    public sealed class Validator : AbstractValidator<GiveSocialDrawPlaceRequest>
    {
        public Validator() =>
            RuleFor(request => request.EntryId)
                .NotEmpty()
                .WithMessage("Pick someone waiting.")
                .OverridePropertyName("entryId");
    }
}
