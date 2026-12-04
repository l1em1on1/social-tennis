using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A game's score in a week's draw (#16, PR 7): the games each side won. Entered by anyone in the game, or whoever runs
/// the Social, during or after the session, where the week keeps scores. It's final at once, and anyone who may enter
/// it may correct it: no Reactions, votes or queue (ADR-0008 is for League Games). A guest has no account, so the others
/// in their game, or a manager, enter it.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>The round is kept as played</b> (<see cref="SocialDrawing.KeepRoundAsync"/>): from its first score, a change to
/// the list leaves its names as they were.</item>
/// <item><b>In the river</b> a level score is a 400: the winners go up a court, so a tie is settled on court first. The
/// singles court beside the river is outside it, and takes one. Once every court of the river has a winner, the next
/// round is worked out (<see cref="SocialDrawing.AdvanceRiverAsync"/>).</item>
/// <item><b>Two at once</b> (ADR-0018): a score already in is corrected only from the version it was read with (409
/// <c>score-changed</c>); the same score again changes nothing.</item>
/// <item>A game the week hasn't is a 404; someone who sees the Social but isn't in the game and doesn't run it, a 403
/// <c>not-in-game</c>. Refused with 409: a week that keeps no scores (<c>no-scores</c>), one not started
/// (<c>session-not-started</c>) and one that's off (<c>session-off</c>). An ended Social keeps its weeks played, and
/// their scores can still go in.</item>
/// </list>
/// </remarks>
public static class ScoreSocialGame
{
    public const string LevelInTheRiver = "A river game can't end level: settle it on court, then put in the winning score.";

    public static async Task<Results<NoContent, NotFound, ProblemHttpResult, ValidationProblem>> HandleAsync(
        Guid socialId,
        DateOnly date,
        Guid gameId,
        ScoreSocialGameRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var runs = await access.RunsSocialAsync(user, socialId, cancellationToken);
        await using var transaction = await SocialSchedule.LockAsync(db, socialId, cancellationToken);
        var schedule = await SocialSchedule.LoadAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        if (schedule?.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        var game = await db.SocialGames.SingleOrDefaultAsync(g => g.Id == gameId && g.SocialId == socialId && g.Date == date, cancellationToken);
        if (game is null)
        {
            return TypedResults.NotFound();
        }

        if (!runs)
        {
            var yours = await SocialDrawing.PlayersOfAsync(db, schedule.Social.ClubId, user.UserId(), cancellationToken);
            var holders = await SocialDrawing.HoldersAsync(db, socialId, date, game.Round, cancellationToken);
            if (!game.Places().Any(p => holders.TryGetValue(p, out var holder) && holder.PlayerId is { } id && yours.Contains(id)))
            {
                return NotInGame();
            }
        }

        if (SocialDrawing.ScoringClosed(week) is { } closed)
        {
            return closed;
        }

        var draw = await db.SocialDraws.AsNoTracking().SingleAsync(d => d.SocialId == socialId && d.Date == date, cancellationToken);
        var river = SocialDrawing.InTheRiver(draw, game.Court);
        if (river && request.Side1 == request.Side2)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["side2"] = [LevelInTheRiver] });
        }

        if (game.Scored)
        {
            if ((game.Side1Games, game.Side2Games) == (request.Side1, request.Side2))
            {
                return TypedResults.NoContent();
            }

            if (request.Version != game.Version)
            {
                return ScoreChanged();
            }
        }

        var winner = game.Winner;
        schedule.KeepOpen(db, now);
        await SocialDrawing.KeepRoundAsync(db, socialId, date, game.Round, cancellationToken);
        game.Side1Games = request.Side1;
        game.Side2Games = request.Side2;
        game.ScoredAt = now;
        await db.SaveChangesAsync(cancellationToken);
        if (river)
        {
            await SocialDrawing.AdvanceRiverAsync(db, draw, game.Round, winnerChanged: winner != game.Winner, cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    public static ProblemHttpResult NotInGame() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status403Forbidden,
            type: "not-in-game",
            title: "Only someone in this game, or whoever runs the social, can put its score in.");

    public static ProblemHttpResult ScoreChanged() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "score-changed",
            title: "Someone put a score in for this game while you were looking.",
            detail: "Have a look at it, and change it if it's wrong.");
}
