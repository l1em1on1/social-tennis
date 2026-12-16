using FluentValidation;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>Who stands in for a regular Player in one Game.</summary>
/// <param name="SubstituteId">The Player who stands in: an active member of the League's Club, not already in the Game.</param>
public record NameSubstituteRequest(Guid SubstituteId)
{
    public sealed class Validator : AbstractValidator<NameSubstituteRequest>
    {
        public Validator() =>
            RuleFor(request => request.SubstituteId).NotEmpty().WithMessage("Pick who stands in.").OverridePropertyName("substituteId");
    }
}
