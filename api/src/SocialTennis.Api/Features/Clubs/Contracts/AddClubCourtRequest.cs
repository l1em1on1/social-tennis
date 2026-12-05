using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>A court the Club has (#352). It can be played on from the start.</summary>
/// <param name="Number">Its number at the Club, from 1 to 99: no other court of the Club's has it.</param>
/// <param name="Lights">Whether it has lights installed.</param>
public record AddClubCourtRequest(int Number, CourtSurface Surface, bool Lights) : ICourtSettings
{
    public sealed class Validator : AbstractValidator<AddClubCourtRequest>
    {
        public Validator() => ClubCourtRules.Court(this);
    }
}
