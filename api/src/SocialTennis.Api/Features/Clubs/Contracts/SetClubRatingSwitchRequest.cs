using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>Which Rating a Club's draws and proposed ladders read, as its managers switch it.</summary>
/// <param name="UsesWorkedOutRating">
/// True for the one worked out from results, false for the typed one. Required: left out is a 400, never a switch back.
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
