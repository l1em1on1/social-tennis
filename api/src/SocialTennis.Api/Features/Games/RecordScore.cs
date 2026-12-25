using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// A Manager records the Score of a Game nobody has scored: one of the
/// ways to settle what holds up a Stage's close. It names no Player, records who
/// played it as the Game stands (Substitutes included), and its history
/// starts with the Manager's entry.
/// </summary>
/// <remarks>
/// Managers only, by the routing table's policy (ADR-0017).
/// <list type="bullet">
/// <item>No such Game: 404.</item>
/// <item>Otherwise <see cref="GameRules"/>: a Game marked not played (undo that first), one with a Score (also when a
/// Player enters one at the same time; change one with an override), or one whose Stage has closed: 409
/// <c>not-played</c>, <c>already-scored</c> or <c>stage-closed</c>, in that order.</item>
/// <item>The format and date rules of entering one: 400 under the wire name.</item>
/// </list>
/// </remarks>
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
            return TypedResults.ValidationProblem(errors);
        }

        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        var version = await GameScores.CreateAsync(
            db, game, lineup, request, winner, ScoreChangeKind.Recorded, clock.GetUtcNow(), user.UserId(), null, cancellationToken);
        GameScores.Tell(notifier, game, lineup, version, user.UserId(), null, changed: false);
        return TypedResults.NoContent();
    }
}
