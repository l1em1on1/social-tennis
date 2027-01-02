using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>
/// Picks says whose a shared name is, or who a new one is. A new name left out of them is someone new, with the Level it's
/// given, if any.
/// </summary>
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
