using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

public record AddClubCourtRequest(int Number, CourtSurface Surface, bool Lights) : ICourtSettings
{
    public sealed class Validator : AbstractValidator<AddClubCourtRequest>
    {
        public Validator() => ClubCourtRules.Court(this);
    }
}
