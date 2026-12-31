using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>Names no Player. Undo a Game marked not played first; change a Score with an override.</summary>
public static class RecordScore
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        RecordScoreRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var game = await LockedGame.LockAsync(db, gameId, cancellationToken);
        if (game is null)
        {
            return TypedResults.NotFound();
        }

        var answer = GameRules.For(GameOperation.RecordScore, game.State, GameCaller.Manager);
        if (answer.Verdict is not GameVerdict.Permitted)
        {
            return GameScores.Refused(answer);
        }

        var today = ClubCalendar.Today(game.TimeZone, clock);
        var (winner, errors) = GameScores.Check(game.ScoreFormat, game.StageNumber, game.StageStart, today, request);
        if (errors.Count > 0)
        {
            return FieldErrors.Problem(errors);
        }

        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        var version = await GameScores.CreateAsync(
            db, game, lineup, request, winner, ScoreChangeKind.Recorded, clock.GetUtcNow(), user.UserId(), null, cancellationToken);
        await GameScores.TellAsync(db, notifier, game, lineup, version, user.UserId(), null, changed: false, cancellationToken);
        return TypedResults.NoContent();
    }
}
