using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Features.Games;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>One Player answers for the side that didn't enter it, and the score is approved.</summary>
public static class ConfirmChallengeScore
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid challengeId,
        Guid playerId,
        ConfirmChallengeScoreRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var locked = await LockedChallenge.ForPlayerAsync(db, challengeId, playerId, user.UserId(), clock, cancellationToken);
        if (locked is null)
        {
            return TypedResults.NotFound();
        }

        var now = clock.GetUtcNow();
        if (locked.Challenge.Score is not { } score
            || locked.Challenge.Players.Single(p => p.PlayerId == playerId).Side != score.AskedSide)
        {
            return Refusals.Conflict(RefusalCode.NothingToAnswer, "The score has nothing for this side to answer.");
        }

        if (score.Version != request.Version && score.ConfirmedAt is null)
        {
            return GameScores.ScoreChanged();
        }

        if (score.StatusAt(now) is ChallengeScoreStatus.Approved)
        {
            return TypedResults.NoContent();
        }

        score.ConfirmedAt = now;
        await locked.CommitAndTakeBackNewsAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
