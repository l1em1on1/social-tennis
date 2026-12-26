using FluentValidation;

namespace SocialTennis.Api.Features.Socials.Contracts;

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
