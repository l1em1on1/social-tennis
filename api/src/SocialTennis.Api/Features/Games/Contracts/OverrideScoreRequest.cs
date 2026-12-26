using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>Version is the Score's that the override was made from (ADR-0018).</summary>
public record OverrideScoreRequest(DateOnly PlayedOn, IReadOnlyList<ScoreSet> Sets, int? RetirementWinner, uint Version) : IScoreEntry
{
    public sealed class Validator : AbstractValidator<OverrideScoreRequest>
    {
        public Validator() => Include(new IScoreEntry.Validator());
    }
}
