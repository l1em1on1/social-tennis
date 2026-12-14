using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>
/// Everything the holder may change, as a whole: a field left out is cleared.
/// There is no Level or Rating here on purpose: each Club's managers give those
/// (<see cref="Clubs.SetClubMemberLevel"/>, <see cref="Clubs.SetClubMemberRating"/>; ADR-0007).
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
