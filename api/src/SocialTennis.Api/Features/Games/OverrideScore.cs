using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// A Manager overrides a Game's Score (CONTEXT.md, Score), whether its
/// Stage is open or closed. The override is kept in the Score's history, as
/// the Manager's, with the old value.
/// </summary>
/// <remarks>
/// Managers only, by the routing table's policy (ADR-0017). A Manager who
/// plays in the Game corrects it as their Player while the Stage is open,
/// like anyone in it, and overrides it after.
/// <list type="bullet">
/// <item>No such Game: 404.</item>
/// <item>Otherwise <see cref="GameRules"/>: a Game marked not played, or one with no Score yet (a Manager records one
/// with <see cref="RecordScore"/>): 409 <c>not-played</c> or <c>not-scored</c>, in that order.</item>
/// <item>An override made from an older version than the Score's: 409 <c>score-changed</c> (ADR-0018).</item>
/// <item>The format and date rules of entering one: 400 under the wire name.</item>
/// </list>
/// </remarks>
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
            return TypedResults.ValidationProblem(errors);
        }

        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        var score = await db.Scores.SingleAsync(s => s.LeagueId == game.LeagueId && s.GameId == gameId, cancellationToken);
        var change = await GameScores.ChangeAsync(
            db, score, request, request.Version, winner, ScoreChangeKind.Overridden, clock.GetUtcNow(), user.UserId(), null, cancellationToken);
        if (change.Refused is { } refused)
        {
            return refused;
        }

        await game.CommitAsync(cancellationToken);
        if (change.Version is { } version)
        {
            GameScores.Tell(notifier, game, lineup, version, user.UserId(), null, changed: true);
        }

        return TypedResults.NoContent();
    }
}
