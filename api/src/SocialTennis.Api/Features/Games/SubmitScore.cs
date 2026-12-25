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
/// A Player who played a League Game enters its Score: the Date played
/// and its Sets, or a Retirement with a declared winner. It records who
/// entered it, and who played it (Substitutes included), and its history starts with that entry.
/// </summary>
/// <remarks>
/// Who may, and what answers otherwise:
/// <list type="bullet">
/// <item>A Player the signed-in User doesn't hold: 404.</item>
/// <item>A Game the User can't see (<see cref="GameAccess"/>: none of their Players in its Club is in its League or plays it, and they aren't a Manager): 404, as for its Match screen.</item>
/// <item>The User's Player, in the League or a Manager, but not playing this Game, or no longer in the Club: 403 <c>not-in-game</c>. Who plays is its
/// <see cref="Domain.GameLineup"/>: a Substitute enters it, not the Player they stand in for. A Manager changes a Score only by overriding one (<see cref="OverrideScore"/>).</item>
/// <item>Otherwise <see cref="GameRules"/>: a Game marked not played, one with a Score (also when two are entered at
/// once), or one whose Stage has closed (what's missing then is the Manager's to resolve): 409 <c>not-played</c>,
/// <c>already-scored</c> or <c>stage-closed</c>, in that order. A Game with a withdrawn Side still takes one.</item>
/// <item>Sets the League's format doesn't allow (<see cref="ScoreRules"/>), or a Date played before the
/// Stage started or after today in the Club's time zone: 400, with the problem under its wire name
/// (ADR-0017), so the form shows it where it belongs.</item>
/// </list>
/// </remarks>
public static class SubmitScore
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid playerId,
        SubmitScoreRequest request,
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

        var answer = GameRules.For(GameOperation.EnterScore, game.State, GameCaller.Player(viewer.Plays(playerId)));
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

        var version = await GameScores.CreateAsync(
            db, game, lineup, request, winner, ScoreChangeKind.Entered, clock.GetUtcNow(), userId, playerId, cancellationToken);
        GameScores.Tell(notifier, game, lineup, version, userId, playerId, changed: false);
        return TypedResults.NoContent();
    }
}
