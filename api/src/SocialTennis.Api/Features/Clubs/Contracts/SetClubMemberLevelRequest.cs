using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>Level is 1 to 5, 5 the strongest. Null clears it.</summary>
public record SetClubMemberLevelRequest(int? Level)
{
    public sealed class Validator : AbstractValidator<SetClubMemberLevelRequest>
    {
        // Unset is fine: a Club manager clears a Level by sending none.
        public Validator() =>
            RuleFor(request => request.Level)
                .Must(level => level is null or (>= Player.MinLevel and <= Player.MaxLevel))
                .WithMessage($"A level is between {Player.MinLevel} and {Player.MaxLevel}.")
                .OverridePropertyName("level");
    }
}
