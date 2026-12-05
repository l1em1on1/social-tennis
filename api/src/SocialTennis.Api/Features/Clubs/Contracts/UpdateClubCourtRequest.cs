using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>A court as a Manager changes it (#352): all it is, and whether it can be played on.</summary>
/// <param name="Number">Its number at the Club, from 1 to 99: no other court of the Club's has it.</param>
/// <param name="Lights">Whether it has lights installed.</param>
/// <param name="Disabled">
/// Whether it's disabled while it can't be played on (works, repairs). Socials' weeks still to start play without it, and
/// weeks under way or played keep it. Enabled again, it comes back to the weeks still to start.
/// </param>
public record UpdateClubCourtRequest(int Number, CourtSurface Surface, bool Lights, bool Disabled) : ICourtSettings
{
    public sealed class Validator : AbstractValidator<UpdateClubCourtRequest>
    {
        public Validator() => ClubCourtRules.Court(this);
    }
}
