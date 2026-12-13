using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>A court as a Manager changes it: all it is.</summary>
/// <param name="Number">Its number at the Club, from 1 to 99: no other court of the Club's has it.</param>
/// <param name="Lights">Whether it has lights installed.</param>
public record UpdateClubCourtRequest(int Number, CourtSurface Surface, bool Lights) : ICourtSettings
{
    public sealed class Validator : AbstractValidator<UpdateClubCourtRequest>
    {
        public Validator() => ClubCourtRules.Court(this);
    }
}
