using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>A Score for a Game, entered by a Player who played it.</summary>
public record SubmitScoreRequest(DateOnly PlayedOn, IReadOnlyList<ScoreSet> Sets, int? RetirementWinner) : IScoreEntry
{
    public sealed class Validator : AbstractValidator<SubmitScoreRequest>
    {
        public Validator() => Include(new IScoreEntry.Validator());
    }
}
