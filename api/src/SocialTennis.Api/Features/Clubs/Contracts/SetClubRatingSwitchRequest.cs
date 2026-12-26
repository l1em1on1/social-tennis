using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>Nullable so that one left out is a 400, never a switch back to Levels.</summary>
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
