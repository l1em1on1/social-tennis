using FluentValidation;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>Who stands in for a regular Player in one Game (#11), and who says so.</summary>
/// <param name="PlayerId">
/// The Acting Player: a regular of the Game on the replaced Player's Side, held by the signed-in User. None when
/// acting as a manager of the League, for a Player who doesn't use the app.
/// </param>
/// <param name="SubstituteId">The Player who stands in: an active member of the League's Club, not already in the Game.</param>
public record NameSubstituteRequest(Guid? PlayerId, Guid SubstituteId)
{
    public sealed class Validator : AbstractValidator<NameSubstituteRequest>
    {
        public Validator() =>
            RuleFor(request => request.SubstituteId).NotEmpty().WithMessage("Pick who stands in.").OverridePropertyName("substituteId");
    }
}
