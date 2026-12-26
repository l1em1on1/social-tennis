using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>True for the Rating worked out from results, false to go by each member's Level.</summary>
public record SetClubRatingSwitchRequest(bool? UsesWorkedOutRating)
{
    public sealed class Validator : AbstractValidator<SetClubRatingSwitchRequest>
    {
        public Validator() =>
            RuleFor(request => request.UsesWorkedOutRating)
                .NotNull()
                .WithMessage("Say which rating the club uses.")
                .OverridePropertyName("usesWorkedOutRating");
    }
}
