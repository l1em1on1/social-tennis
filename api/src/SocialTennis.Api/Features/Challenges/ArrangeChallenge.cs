using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>Any of its Players may, and the last change stands. Nobody answers again for it.</summary>
public static class ArrangeChallenge
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid challengeId,
        Guid playerId,
        ArrangeChallengeRequest request,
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

        if (ChallengeDates.Problem(request.Date, locked.Today) is { } problem)
        {
            return FieldErrors.Problem("date", problem);
        }

        var challenge = locked.Challenge;
        var before = (challenge.Date, challenge.StartTime, challenge.Court);
        var after = (request.Date, request.StartTime, Court: ChallengeDates.Court(request.Court));
        if (before == after)
        {
            return TypedResults.NoContent();
        }

        (challenge.Date, challenge.StartTime, challenge.Court) = after;
        await locked.CommitAndTakeBackNewsAsync(cancellationToken);
        notifier.Raise(
            new ChallengeChanged(challengeId, playerId, after.Date, after.StartTime, after.Court),
            NotificationAudience.HoldersOf(challenge.Players.Select(p => p.PlayerId), challenge.ClubId, userId));
        return TypedResults.NoContent();
    }
}
