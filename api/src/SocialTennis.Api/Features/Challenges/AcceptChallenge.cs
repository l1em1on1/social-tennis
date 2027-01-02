using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>For every Player of the User's in it at once. The last yes puts it on.</summary>
public static class AcceptChallenge
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid challengeId,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        await using var locked = await LockedChallenge.ForPlayerAsync(db, challengeId, playerId, userId, clock, cancellationToken);
        if (locked is null)
        {
            return TypedResults.NotFound();
        }

        if (!locked.IsStillToPlay)
        {
            return LockedChallenge.Over();
        }

        var unanswered = locked.Held.Where(p => p.AcceptedAt is null).ToList();
        if (unanswered.Count == 0)
        {
            return TypedResults.NoContent();
        }

        var now = clock.GetUtcNow();
        unanswered.ForEach(p => p.AcceptedAt = now);
        if (locked.State is not ChallengeState.On)
        {
            await locked.CommitAnswerAsync(cancellationToken);
            return TypedResults.NoContent();
        }

        await locked.CommitAndTakeBackNewsAsync(cancellationToken);
        var challenge = locked.Challenge;
        notifier.Raise(
            new ChallengeOn(challengeId), NotificationAudience.HoldersOf(challenge.Players.Select(p => p.PlayerId), challenge.ClubId, userId));
        return TypedResults.NoContent();
    }
}
