using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>
/// A field left out is cleared. No Level, on purpose: each Club's managers give that
/// (<see cref="Clubs.SetClubMemberLevel"/>).
/// </summary>
public record UpdatePlayerRequest(string Name, PlayerGender? Gender = null)
{
    public sealed class Validator : AbstractValidator<UpdatePlayerRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Name).PlayerName();
            RuleFor(request => request.Gender).PlayerGender();
        }
    }
}
