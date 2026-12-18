using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>What the Admin decided about a preview's names, as they look it over.</summary>
/// <param name="Levels">
/// A Level for a new name's unclaimed Player, where the Admin gave one; a new name left out has none. One for a name
/// that isn't new is let be.
/// </param>
/// <param name="Picks">Whose each shared name is: one of the Players who have it.</param>
public record SavePastResultsRequest(IReadOnlyList<PastResultNameLevel> Levels, IReadOnlyList<PastResultNamePick> Picks)
{
    public sealed class Validator : AbstractValidator<SavePastResultsRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Levels)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .Must(levels => levels.All(l => l is { Level: >= Player.MinLevel and <= Player.MaxLevel }))
                .WithMessage($"A level is between {Player.MinLevel} and {Player.MaxLevel}.")
                .Must(levels => levels.All(l => l is not null && Named(l.Name)))
                .WithMessage("Each level is for a name from the file.")
                .OverridePropertyName("levels");
            RuleFor(request => request.Picks)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .Must(picks => picks.All(p => p is not null && Named(p.Name)))
                .WithMessage("Each pick is for a name from the file.")
                .OverridePropertyName("picks");
        }

        private static bool Named(string? name) => !string.IsNullOrWhiteSpace(name) && name.Length <= Player.NameMaxLength;
    }
}
