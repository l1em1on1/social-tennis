using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Games.Contracts;

public interface IScoreEntry
{
    /// <summary>In the Club's time zone (ADR-0016).</summary>
    DateOnly PlayedOn { get; }

    /// <summary>
    /// In the order played, Side 1's games first. A Set won on a tiebreak is 6–5 (or 9–8) with both Sides' points; a
    /// Match Tiebreak's games are its points.
    /// </summary>
    IReadOnlyList<ScoreSet> Sets { get; }

    /// <summary>
    /// For a Game that ended early, the Side declared the winner (1 or 2), with the Sets as they stood.
    /// </summary>
    int? RetirementWinner { get; }

    /// <summary>The highest games or points a Set can hold: a long Match Tiebreak stays well under it.</summary>
    public const int MaxInSet = 99;

    /// <summary>Shape only: what the League's format allows is <see cref="ScoreRules"/>, in the handler.</summary>
    public sealed class Validator : AbstractValidator<IScoreEntry>
    {
        public Validator()
        {
            RuleFor(entry => entry.Sets)
                .NotNull()
                .WithProblem(new FieldProblem(FieldErrorCode.NoSets, "Enter the score of each set."))
                .Must(sets => sets is null || sets.All(InRange))
                .WithProblem(new FieldProblem(
                    FieldErrorCode.GamesOutOfRange, $"Games and points are whole numbers from 0 to {MaxInSet}.", MaxInSet))
                .OverridePropertyName("sets");
            RuleFor(entry => entry.RetirementWinner)
                .Must(side => side is null or 1 or 2)
                .WithMessage("A retirement's winner is Side 1 or Side 2.")
                .OverridePropertyName("retirementWinner");
        }

        private static bool InRange(ScoreSet? set) =>
            set is not null
            && new[] { set.First, set.Second, set.FirstTiebreak ?? 0, set.SecondTiebreak ?? 0 }.All(value => value is >= 0 and <= MaxInSet);
    }
}
