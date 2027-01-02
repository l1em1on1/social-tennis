using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>
/// ScoreFormat is null when the score is the games each side won. EndedById is null while it's live, once it has
/// expired, and when it was cancelled because a Player left the Club. Today is the Club's, and StartTime in its time zone.
/// Score is null until one is entered: see its Status before counting it.
/// </summary>
public record ChallengeView(
    Guid Id,
    Guid ClubId,
    string ClubName,
    ChallengeKind Kind,
    ChallengeState State,
    DateOnly Date,
    TimeOnly? StartTime,
    string? Court,
    ScoreFormat? ScoreFormat,
    Guid CreatedById,
    Guid? EndedById,
    IReadOnlyList<ChallengePlayerView> Players,
    DateOnly Today,
    ChallengeScoreView? Score)
{
    public static ChallengeView Of(Challenge challenge, DateOnly today, DateTimeOffset now, Guid userId) => new(
        challenge.Id,
        challenge.ClubId,
        challenge.Club.Name,
        challenge.Kind,
        challenge.StateOn(today),
        challenge.Date,
        challenge.StartTime,
        challenge.Court,
        challenge.ScoreFormat,
        challenge.CreatedById,
        challenge.EndedById,
        [
            .. ChallengeOrder.Of(challenge)
                .Select(p => new ChallengePlayerView(p.PlayerId, p.Player.Name, p.Side, p.AcceptedAt is not null, p.Player.UserId == userId)),
        ],
        today,
        challenge.Score is { } score ? ChallengeScoreView.Of(score, now) : null);
}
