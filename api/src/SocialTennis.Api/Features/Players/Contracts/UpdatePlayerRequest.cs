using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>
/// Everything the holder may change, as a whole: a field left out is cleared.
/// There is no Level here on purpose: each Club's managers give that
/// (<see cref="Clubs.SetClubMemberLevel"/>), and a Rating is worked out from results (ADR-0044).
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
