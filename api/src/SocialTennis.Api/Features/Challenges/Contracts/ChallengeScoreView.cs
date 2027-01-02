using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>
/// Until Status is Approved it counts for nothing, and the side that didn't enter it is asked. AnswerBy is when a score
/// that's Waiting is approved with no answer. Winner is null when the games were level.
/// </summary>
public record ChallengeScoreView(
    IReadOnlyList<ScoreSet> Sets,
    int? Winner,
    bool Retired,
    int EnteredSide,
    Guid? EnteredById,
    ChallengeScoreStatus Status,
    DateTimeOffset? AnswerBy,
    uint Version)
{
    public static ChallengeScoreView Of(ChallengeScore score, DateTimeOffset now) => new(
        score.Sets,
        score.Winner,
        score.Retired,
        score.EnteredSide,
        score.EnteredById,
        score.StatusAt(now),
        score.AnswerBy,
        score.Version);
}
