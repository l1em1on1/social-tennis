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
/// Either Side may, whoever entered it (CONTEXT.md, Score). Once it has a Score, who played is what it recorded: a
/// Substitute corrects it, not the Player they stood in for. An entry that says what the Score already does records
/// nothing. While it waits for a side's answer, that side answers rather than changes it.
/// </summary>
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

        var now = clock.GetUtcNow();
        var side = lineup.SideOf(playerId)!.Value;
        var confirmation = await ScoreConfirmations.ReadAsync(db, gameId, cancellationToken);
        if (confirmation?.AskedSide == side
            && confirmation.StatusAt(now, game.State.StageClosed) is ScoreConfirmationStatus.Waiting or ScoreConfirmationStatus.Queried)
        {
            return ScoreConfirmations.AnswerFirst();
        }

        var score = await db.Scores.SingleAsync(s => s.LeagueId == game.LeagueId && s.GameId == gameId, cancellationToken);
        var change = await GameScores.ChangeAsync(
            db, score, GameScores.ValueOf(request, winner), request.Version, ScoreChangeKind.Corrected, now, userId, playerId, cancellationToken);
        if (change.Refused is { } refused)
        {
            return refused;
        }

        if (change.Version is not null)
        {
            await ScoreConfirmations.AskAsync(db, game, 3 - side, now, cancellationToken);
        }

        await game.CommitAsync(cancellationToken);
        if (change.Version is { } version)
        {
            await GameScores.TellAsync(db, notifier, game, lineup, version, userId, playerId, changed: true, cancellationToken);
        }

        return TypedResults.NoContent();
    }
}
