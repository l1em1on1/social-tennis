using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>
/// One opponent and no partner for singles, a partner and two opponents for doubles. With no ScoreFormat, the score is
/// the games each side won.
/// </summary>
public record CreateChallengeRequest(
    ChallengeKind Kind,
    Guid? PartnerId,
    IReadOnlyList<Guid> OpponentIds,
    DateOnly Date,
    TimeOnly? StartTime,
    string? Court,
    ScoreFormat? ScoreFormat)
{
    public sealed class Validator : AbstractValidator<CreateChallengeRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Kind).IsInEnum()
                .WithMessage("Choose Counts, Friendly or Private.")
                .OverridePropertyName("kind");
            RuleFor(request => request.OpponentIds)
                .Must((request, opponents) => opponents?.Count == (request.PartnerId is null ? 1 : 2))
                .WithMessage("Name one opponent for singles, or a partner and two opponents for doubles.")
                .OverridePropertyName("opponentIds");
            RuleFor(request => request.StartTime).ChallengeStartTime();
            RuleFor(request => request.Court).ChallengeCourt();
            RuleFor(request => request.ScoreFormat!)
                .SetValidator(new ScoreFormatValidator())
                .OverridePropertyName("scoreFormat");
        }
    }
}
