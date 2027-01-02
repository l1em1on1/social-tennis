using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Validation;

public sealed class ScoreFormatValidator : AbstractValidator<ScoreFormat>
{
    public ScoreFormatValidator()
    {
        RuleFor(format => format.GamesPerSet)
            .Must(games => ScoreFormat.AllowedGamesPerSet.Contains(games))
            .WithMessage("A Set is played to 6 or 9 games.")
            .OverridePropertyName("gamesPerSet");
        RuleFor(format => format.SetsPerGame)
            .Must(sets => ScoreFormat.AllowedSetsPerGame.Contains(sets))
            .WithMessage("A Game is one Set, or best of three.")
            .OverridePropertyName("setsPerGame");
        RuleFor(format => format.MatchTiebreakDecider)
            .Must((format, decider) => !decider || format.SetsPerGame == 3)
            .WithMessage("A Match Tiebreak can only decide a best-of-three Game. A one-Set Game has no decider.")
            .OverridePropertyName("matchTiebreakDecider");
    }
}
