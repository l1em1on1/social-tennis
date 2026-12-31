using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Validation;

/// <summary>Both ends, or neither for any Level.</summary>
public interface ILevelRange
{
    int? MinLevel { get; }

    int? MaxLevel { get; }
}

internal static class LevelRangeRules
{
    private static readonly FieldProblem OutOfRange = new(
        FieldErrorCode.LevelOutOfRange, $"Levels go from {Player.MinLevel} to {Player.MaxLevel}.", Player.MaxLevel, Player.MinLevel);

    public static void LevelRange<T>(this AbstractValidator<T> validator)
        where T : ILevelRange
    {
        validator.RuleFor(request => request.MinLevel)
            .Must((request, min) => (min is null) == (request.MaxLevel is null))
            .WithProblem(new FieldProblem(FieldErrorCode.LevelRangeHalfGiven, "Give a level range both ends, or neither for any level."))
            .OverridePropertyName("minLevel");
        validator.RuleFor(request => request.MinLevel)
            .InclusiveBetween(Player.MinLevel, Player.MaxLevel)
            .When(request => request.MinLevel is not null)
            .WithProblem(OutOfRange)
            .OverridePropertyName("minLevel");
        validator.RuleFor(request => request.MaxLevel)
            .InclusiveBetween(Player.MinLevel, Player.MaxLevel)
            .When(request => request.MaxLevel is not null)
            .WithProblem(OutOfRange)
            .OverridePropertyName("maxLevel");
        validator.RuleFor(request => request.MaxLevel)
            .Must((request, max) => request.MinLevel <= max)
            .When(request => request.MinLevel is not null && request.MaxLevel is not null)
            .WithProblem(new FieldProblem(FieldErrorCode.LevelRangeUpsideDown, "The top of the level range can't be below its bottom."))
            .OverridePropertyName("maxLevel");
    }
}
