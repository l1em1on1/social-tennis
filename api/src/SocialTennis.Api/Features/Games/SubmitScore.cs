using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// A Player who played a League Game enters its Score (#38): the Date played
/// and its Sets, or a Retirement with a declared winner. It records who
/// entered it, and who played it (#11: Substitutes included), and its history starts with that entry.
/// </summary>
/// <remarks>
/// Who may, and what answers otherwise:
/// <list type="bullet">
/// <item>A Player the signed-in User doesn't hold: 404.</item>
/// <item>A Game the User can't see (<see cref="GameAccess"/>: none of their Players is in its League or plays it, and they aren't a Manager): 404, as for its Match screen.</item>
/// <item>The User's Player, in the League or a Manager, but not playing this Game: 403 <c>not-in-game</c>. Who plays is its
/// <see cref="Domain.GameLineup"/>: a Substitute enters it, not the Player they stand in for (#11). A Manager changes a Score only by overriding one (<see cref="OverrideScore"/>).</item>
/// <item>A Game that has a Score: 409 <c>already-scored</c>, also when two are entered at once.</item>
/// <item>A Game whose Stage has closed (#10): 409 <c>stage-closed</c>. What's missing then is the Manager's to resolve.</item>
/// <item>A Game a Manager marked not played (#10): 409 <c>not-played</c>.</item>
/// <item>Sets the League's format doesn't allow (<see cref="ScoreRules"/>), or a Date played before the
/// Stage started or after today in the Club's time zone: 400, with the problem under its wire name
/// (ADR-0017), so the form shows it where it belongs.</item>
/// </list>
/// </remarks>
public static class SubmitScore
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        SubmitScoreRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (!await db.Players.AnyAsync(p => p.Id == request.PlayerId && p.UserId == userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (await GameScores.LeagueOfAsync(db, gameId, cancellationToken) is not { } leagueId)
        {
            return TypedResults.NotFound();
        }

        await using var transaction = await GameScores.LockResultsAsync(db, leagueId, cancellationToken);
        var game = await db.Games
            .Where(g => g.Id == gameId)
            .Select(g => new
            {
                g.LeagueId,
                g.Stage.Number,
                g.Stage.StartDate,
                Closed = g.Stage.ClosedAt != null,
                g.Stage.League.Club.TimeZone,
                g.Stage.League.ScoreFormat,
                Scored = g.Score != null,
                Voided = g.VoidedAt != null,
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (game is null)
        {
            return TypedResults.NotFound();
        }

        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        if (!await GameAccess.SeesAsync(db, access, user, game.LeagueId, lineup, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (!lineup.PlaysIn(request.PlayerId))
        {
            return GameScores.NotInGame();
        }

        if (game.Scored)
        {
            return GameScores.AlreadyScored();
        }

        if (game.Closed)
        {
            return GameScores.StageClosed();
        }

        if (game.Voided)
        {
            return GameScores.NotPlayed();
        }

        var today = ClubCalendar.Today(game.TimeZone, clock);
        var (winner, errors) = GameScores.Check(game.ScoreFormat, game.Number, game.StartDate, today, request);
        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var now = clock.GetUtcNow();
        var score = new Score
        {
            GameId = gameId,
            LeagueId = game.LeagueId,
            PlayedOn = request.PlayedOn,
            Sets = [.. request.Sets],
            Winner = winner,
            Retired = request.RetirementWinner is not null,
            SubmittedById = request.PlayerId,
            SubmittedByUserId = userId,
            SubmittedAt = now,
        };
        db.Scores.Add(score);
        db.ScoreChanges.Add(new ScoreChange
        {
            Id = Guid.NewGuid(),
            LeagueId = game.LeagueId,
            GameId = gameId,
            Kind = ScoreChangeKind.Entered,
            At = now,
            ByUserId = userId,
            ByPlayerId = request.PlayerId,
            After = ScoreValue.Of(score),
        });
        GameLineups.Record(db, game.LeagueId, gameId, lineup);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Another Player entered it between the check above and this save: the Score is keyed by its Game.
            return GameScores.AlreadyScored();
        }

        return TypedResults.NoContent();
    }
}
