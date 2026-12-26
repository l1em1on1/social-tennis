using FluentValidation;

namespace SocialTennis.Api.Features.Games.Contracts;

public record NameSubstituteRequest(Guid SubstituteId)
{
    public sealed class Validator : AbstractValidator<NameSubstituteRequest>
    {
        public Validator() =>
            RuleFor(request => request.SubstituteId).NotEmpty().WithMessage("Pick who stands in.").OverridePropertyName("substituteId");
    }
}
