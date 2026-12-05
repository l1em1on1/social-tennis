using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>
/// Everything the holder may change, as a whole: a field left out is cleared.
/// There is no Level or Rating here on purpose: a Club manager gives those
/// (<see cref="Clubs.SetClubMemberLevel"/>, <see cref="SetPlayerRating"/>; #15, #340, ADR-0007).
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
