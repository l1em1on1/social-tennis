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
    public static void LevelRange<T>(this AbstractValidator<T> validator)
        where T : ILevelRange
    {
        validator.RuleFor(request => request.MinLevel)
            .Must((request, min) => (min is null) == (request.MaxLevel is null))
            .WithMessage("Give a level range both ends, or neither for any level.")
            .OverridePropertyName("minLevel");
        validator.RuleFor(request => request.MinLevel)
            .InclusiveBetween(Player.MinLevel, Player.MaxLevel)
            .When(request => request.MinLevel is not null)
            .WithMessage($"Levels go from {Player.MinLevel} to {Player.MaxLevel}.")
            .OverridePropertyName("minLevel");
        validator.RuleFor(request => request.MaxLevel)
            .InclusiveBetween(Player.MinLevel, Player.MaxLevel)
            .When(request => request.MaxLevel is not null)
            .WithMessage($"Levels go from {Player.MinLevel} to {Player.MaxLevel}.")
            .OverridePropertyName("maxLevel");
        validator.RuleFor(request => request.MaxLevel)
            .Must((request, max) => request.MinLevel <= max)
            .When(request => request.MinLevel is not null && request.MaxLevel is not null)
            .WithMessage("The top of the level range can't be below its bottom.")
            .OverridePropertyName("maxLevel");
    }
}
