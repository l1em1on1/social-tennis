using FluentValidation;

namespace SocialTennis.Api.Features.Players.Contracts;

/// <param name="Level">1 to 5, 5 the strongest; none clears it.</param>
public record SetPlayerLevelRequest(int? Level)
{
    public sealed class Validator : AbstractValidator<SetPlayerLevelRequest>
    {
        public Validator() => RuleFor(request => request.Level).PlayerLevel();
    }
}
