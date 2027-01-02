using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>
/// The first, a correction, or the other side's own version, which queries the one there. Each asks the side that didn't
/// enter it. Nobody else settles it: see <see cref="ChallengeScore"/>.
/// </summary>
public static class EnterChallengeScore
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid challengeId,
        Guid playerId,
        EnterChallengeScoreRequest request,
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

        var (challenge, now) = (locked.Challenge, clock.GetUtcNow());
        var before = challenge.Score;
        var side = challenge.Players.Single(p => p.PlayerId == playerId).Side;
        if (Refusal(locked, now) is { } refused)
        {
            return refused;
        }

        if (before?.Version != request.Version)
        {
            return GameScores.ScoreChanged();
        }

        var check = Check(challenge.ScoreFormat, request);
        if (check.Problem is { } problem)
        {
            return FieldErrors.Problem(check.Field!, problem);
        }

        var retired = request.RetirementWinner is not null;
        if (before is not null && (before.Winner, before.Retired) == (check.Winner, retired) && before.Sets.SequenceEqual(request.Sets))
        {
            return side == before.EnteredSide
                ? TypedResults.NoContent()
                : FieldErrors.Problem("sets", new FieldProblem(FieldErrorCode.SameScore, "That's the score they entered. If it's right, confirm it."));
        }

        var queried = before is not null && (before.AnswerBy is null || side != before.EnteredSide);
        var score = challenge.Score ??= new ChallengeScore { ChallengeId = challengeId };
        score.Sets = [.. request.Sets];
        (score.Winner, score.Retired) = (check.Winner, retired);
        (score.EnteredSide, score.EnteredById, score.EnteredAt) = (side, playerId, now);
        score.AnswerBy = queried ? null : now.AddDays(ChallengeScore.DaysToAnswer);
        await locked.CommitAndTakeBackNewsAsync(cancellationToken);
        notifier.Raise(
            new ChallengeScoreEntered(challengeId, score.Version),
            NotificationAudience.HoldersOf(
                challenge.Players.Where(p => p.Side == score.AskedSide).Select(p => p.PlayerId), challenge.ClubId, userId));
        return TypedResults.NoContent();
    }

    private static ProblemHttpResult? Refusal(LockedChallenge locked, DateTimeOffset now) =>
        locked.Challenge.Score?.StatusAt(now) is ChallengeScoreStatus.Approved ? LockedChallenge.Scored()
        : locked.State switch
        {
            ChallengeState.On when locked.Challenge.Date <= locked.Today => null,
            ChallengeState.On or ChallengeState.Waiting =>
                Refusals.Conflict(RefusalCode.ChallengeNotYet, "It takes a score from its date, once everyone in it has said yes."),
            _ => LockedChallenge.Over(),
        };

    private static (int? Winner, string? Field, FieldProblem? Problem) Check(ScoreFormat? format, EnterChallengeScoreRequest entry)
    {
        if (format is not null)
        {
            var check = ScoreRules.Check(format, entry.Sets, entry.RetirementWinner);
            return check.IsValid ? (check.Winner, null, null) : (null, check.Field, check.Problem);
        }

        return entry switch
        {
            { Sets.Count: 0 } => (null, "sets", new FieldProblem(FieldErrorCode.NoSets, "Enter the games each side won.")),
            { RetirementWinner: null, Sets: [{ FirstTiebreak: null, SecondTiebreak: null } games] } =>
                (games.First == games.Second ? null : games.First > games.Second ? 1 : 2, null, null),
            _ => (null, "sets", new FieldProblem(FieldErrorCode.Invalid, "The score is the games each side won, as one set.")),
        };
    }
}
