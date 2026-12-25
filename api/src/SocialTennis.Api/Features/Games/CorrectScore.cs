using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// A Player who played a Game corrects its Score while its Stage is open
/// (CONTEXT.md, Score): either Side, whoever entered it. The change is
/// kept in the Score's history, with the old value, for the League to see.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item>A Player the User doesn't hold, or a Game they can't see: 404, as for entering one.</item>
/// <item>Their Player not playing this Game, or no longer in the Club: 403 <c>not-in-game</c>. Once it has a Score, who played is what it
/// recorded: a Substitute corrects it, not the Player they stood in for.</item>
/// <item>Otherwise <see cref="GameRules"/>: a Game marked not played, one with no Score yet (enter one instead), or one
/// whose Stage has closed (only a Manager's override changes it then): 409 <c>not-played</c>, <c>not-scored</c> or
/// <c>stage-closed</c>, in that order.</item>
/// <item>A correction made from an older version than the Score's: 409 <c>score-changed</c>, and nothing
/// changes (ADR-0018). The web app shows the Score as it is now, to make the change again.</item>
/// <item>The format and date rules of entering one: 400 under the wire name.</item>
/// </list>
/// A correction that says what the Score already does changes nothing and records nothing.
/// </remarks>
public static class CorrectScore
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid playerId,
        CorrectScoreRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (!await HeldPlayers.IsHeldByAsync(db, playerId, userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        await using var game = await LockedGame.LockAsync(db, gameId, cancellationToken);
        if (game is null)
        {
            return TypedResults.NotFound();
        }

        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        var viewer = await GameAccess.ViewerAsync(db, access, user, game.LeagueId, lineup, cancellationToken);
        if (!viewer.Sees)
        {
            return TypedResults.NotFound();
        }

        var answer = GameRules.For(GameOperation.CorrectScore, game.State, GameCaller.Player(viewer.Plays(playerId)));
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

        var score = await db.Scores.SingleAsync(s => s.LeagueId == game.LeagueId && s.GameId == gameId, cancellationToken);
        var change = await GameScores.ChangeAsync(
            db, score, request, request.Version, winner, ScoreChangeKind.Corrected, clock.GetUtcNow(), userId, playerId, cancellationToken);
        if (change.Refused is { } refused)
        {
            return refused;
        }

        await game.CommitAsync(cancellationToken);
        if (change.Version is { } version)
        {
            GameScores.Tell(notifier, game, lineup, version, userId, playerId, changed: true);
        }

        return TypedResults.NoContent();
    }
}
