using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// Open Stage or closed (CONTEXT.md, Score). A Manager who plays in the Game corrects it as their Player while the
/// Stage is open. Saved as it was, it settles one the other side queried.
/// </summary>
public static class OverrideScore
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        OverrideScoreRequest request,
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

        var answer = GameRules.For(GameOperation.OverrideScore, game.State, GameCaller.Manager);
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
        var score = await db.Scores.SingleAsync(s => s.LeagueId == game.LeagueId && s.GameId == gameId, cancellationToken);
        var now = clock.GetUtcNow();
        var change = await GameScores.ChangeAsync(
            db, score, GameScores.ValueOf(request, winner), request.Version, ScoreChangeKind.Overridden, now, user.UserId(), null, cancellationToken);
        if (change.Refused is { } refused)
        {
            return refused;
        }

        await ScoreConfirmations.SettleAsync(db, gameId, changed: change.Version is not null, now, cancellationToken);
        await game.CommitAsync(cancellationToken);
        if (change.Version is { } version)
        {
            await GameScores.TellAsync(db, notifier, game, lineup, version, user.UserId(), null, changed: true, cancellationToken);
        }

        return TypedResults.NoContent();
    }
}
