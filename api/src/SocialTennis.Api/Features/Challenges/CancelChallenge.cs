using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>Any of its Players may, whoever made it.</summary>
public static class CancelChallenge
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

        if (locked.State is ChallengeState.Cancelled)
        {
            return TypedResults.NoContent();
        }

        if (!locked.IsStillToPlay)
        {
            return LockedChallenge.Over();
        }

        locked.End(ChallengeEnding.Cancelled, playerId, clock.GetUtcNow());
        await locked.CommitAndTakeBackNewsAsync(cancellationToken);
        var challenge = locked.Challenge;
        notifier.Raise(
            new ChallengeCancelled(challengeId),
            NotificationAudience.HoldersOf(challenge.Players.Select(p => p.PlayerId), challenge.ClubId, userId));
        return TypedResults.NoContent();
    }
}
