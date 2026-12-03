using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>No Level and no Rating: a Club manager gives those (#15, ADR-0007).</summary>
/// <param name="Gender">Optional: the first sign-in asks only for a name.</param>
public record CreatePlayerRequest(string Name, PlayerGender? Gender = null)
{
    public sealed class Validator : AbstractValidator<CreatePlayerRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Name).PlayerName();
            RuleFor(request => request.Gender).PlayerGender();
        }
    }
}
