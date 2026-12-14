using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>Whether a Club's draws and proposed ladders read the Rating worked out from results, as its managers switch it.</summary>
/// <param name="UsesWorkedOutRating">
/// True for the Rating worked out from results, false to go by each member's Level. Required: left out is a 400, never
/// a switch back.
/// </param>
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
