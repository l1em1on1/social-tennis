using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>A Game's Score as corrected by a Player who played it, while its Stage is open.</summary>
/// <param name="Version">The Score's version the correction was made from (ADR-0018).</param>
public record CorrectScoreRequest(
    DateOnly PlayedOn, IReadOnlyList<ScoreSet> Sets, int? RetirementWinner, uint Version) : IScoreEntry
{
    public sealed class Validator : AbstractValidator<CorrectScoreRequest>
    {
        public Validator() => Include(new IScoreEntry.Validator());
    }
}
