using System.Globalization;
using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// A Player in a League Game sets the Date its Players agreed, with its start
/// time (#276), and may note the Court (#9). Any of them may, and the last change stands (owner,
/// 2026-11-27). Courts are the Players' business (ADR-0006): the note is
/// theirs, and a Manager doesn't set either.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item>A Player the signed-in User doesn't hold, or a Game they can't see: 404, as for its Match screen.</item>
/// <item>The User's Player, but not playing this Game (<see cref="Domain.GameLineup"/>: a Substitute arranges it, not the
/// Player they stand in for, #11): 403 <c>not-in-game</c>.</item>
/// <item>A Game with a Score (it's been played), one marked not played, or one whose Stage has closed:
/// 409 <c>already-scored</c>, <c>not-played</c> or <c>stage-closed</c>.</item>
/// <item>A Date before its Stage starts or after its League ends: 400 under <c>date</c>. A Stage held up past
/// its deadline is still open, so a Date after the Stage's end is fine.</item>
/// </list>
/// It holds the League's results lock, as entering a Score does, so it can't land on a Game a close or a
/// Manager's move is taking away. Once saved, a Date set or moved (a new Date or start time) is a
/// <see cref="GameDateAgreed"/> notification for the Game's other Players (#22); clearing it, saving it unchanged
/// or changing only the Court is none.
/// </remarks>
public static class ArrangeGame
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        ArrangeGameRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        INotifier notifier,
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
                g.Stage.StartDate,
                LeagueEndDate = g.Stage.League.EndDate,
                Closed = g.Stage.ClosedAt != null,
                Scored = g.Score != null,
                Voided = g.VoidedAt != null,
                g.Date,
                g.StartTime,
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
            return Refused(StatusCodes.Status403Forbidden, "not-in-game", "Only a Player in this game can arrange it.");
        }

        if (game.Closed)
        {
            return Refused(StatusCodes.Status409Conflict, "stage-closed", "This game's Stage has closed, so it isn't arranged any more.");
        }

        if (game.Voided)
        {
            return Refused(StatusCodes.Status409Conflict, "not-played", "A manager marked this game as not played, so it isn't arranged.");
        }

        if (game.Scored)
        {
            return Refused(StatusCodes.Status409Conflict, "already-scored", "This game has been played: it has a score.");
        }

        if (request.Date is { } date && (date < game.StartDate || date > game.LeagueEndDate))
        {
            var format = (DateOnly day) => day.ToString("d MMM yyyy", CultureInfo.InvariantCulture);
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["date"] = [$"Pick a day from {format(game.StartDate)}, when the Stage starts, to {format(game.LeagueEndDate)}, when the League ends."],
            });
        }

        var court = request.Court?.Trim();
        var startTime = request.Date is null ? null : request.StartTime;
        await db.Games
            .Where(g => g.Id == gameId)
            .ExecuteUpdateAsync(
                set => set
                    .SetProperty(g => g.Date, request.Date)
                    .SetProperty(g => g.StartTime, startTime)
                    .SetProperty(g => g.Court, string.IsNullOrEmpty(court) ? null : court)
                    .SetProperty(g => g.DateSetById, request.Date is null ? (Guid?)null : request.PlayerId),
                cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        // Saved, so its other Players hear of it: who plays it (#11), not the Player who set it, nor any other the
        // signed-in User holds. Whether, how and when they're told is the notifications' business (ADR-0040).
        if (request.Date is { } agreed && (agreed != game.Date || startTime != game.StartTime))
        {
            notifier.Raise(
                new GameDateAgreed(gameId, request.PlayerId, agreed, startTime, string.IsNullOrEmpty(court) ? null : court),
                NotificationAudience.HoldersOf(lineup.Plays.Select(e => e.PlayerId).Where(id => id != request.PlayerId), userId));
        }

        return TypedResults.NoContent();
    }

    /// <summary>The same problem types as entering a Score, worded for arranging the Game.</summary>
    private static ProblemHttpResult Refused(int status, string type, string title) =>
        TypedResults.Problem(statusCode: status, type: type, title: title);
}
