using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

public record UpdateClubCourtRequest(int Number, CourtSurface Surface, bool Lights) : ICourtSettings
{
    public sealed class Validator : AbstractValidator<UpdateClubCourtRequest>
    {
        public Validator() => ClubCourtRules.Court(this);
    }
}
