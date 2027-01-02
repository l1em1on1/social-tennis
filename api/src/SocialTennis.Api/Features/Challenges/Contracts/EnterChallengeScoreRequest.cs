using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;

namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>
/// When the score is the games each side won, Sets is one holding them, which may be level. Version is that of the score
/// it replaces (ADR-0018). None enters the first.
/// </summary>
public record EnterChallengeScoreRequest(IReadOnlyList<ScoreSet> Sets, int? RetirementWinner, uint? Version = null) : ISetsEntry
{
    public sealed class Validator : AbstractValidator<EnterChallengeScoreRequest>
    {
        public Validator() => Include(new ISetsEntry.Validator());
    }
}
