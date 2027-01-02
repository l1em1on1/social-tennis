using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>One no ends it for everyone. Whoever said yes cancels instead (<see cref="CancelChallenge"/>).</summary>
public static class DeclineChallenge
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

        var challenge = locked.Challenge;
        if (challenge is { Ending: ChallengeEnding.Declined } && challenge.EndedById == playerId)
        {
            return TypedResults.NoContent();
        }

        if (!locked.IsStillToPlay)
        {
            return LockedChallenge.Over();
        }

        if (challenge.Players.Single(p => p.PlayerId == playerId).AcceptedAt is not null)
        {
            return Refusals.Conflict(RefusalCode.ChallengeAccepted, "The Player said yes already: cancel it instead.");
        }

        locked.End(ChallengeEnding.Declined, playerId, clock.GetUtcNow());
        await locked.CommitAndTakeBackNewsAsync(cancellationToken);
        notifier.Raise(
            new ChallengeDeclined(challengeId),
            NotificationAudience.HoldersOf(challenge.Players.Select(p => p.PlayerId), challenge.ClubId, userId));
        return TypedResults.NoContent();
    }
}
