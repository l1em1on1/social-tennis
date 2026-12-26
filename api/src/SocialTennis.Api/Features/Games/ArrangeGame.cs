using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// Any Player in the Game may, and the last change stands: a Manager doesn't (CONTEXT.md, Game). Under the League's
/// results lock, so it can't land on a Game a close or a Manager's move is taking away.
/// </summary>
public static class ArrangeGame
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid playerId,
        ArrangeGameRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        Notifier notifier,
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

        var answer = GameRules.For(GameOperation.Arrange, game.State, GameCaller.Player(viewer.Plays(playerId)));
        if (answer.Verdict is not GameVerdict.Permitted)
        {
            return Refused(answer);
        }

        if (request.Date is { } date && (date < game.StageStart || date > game.LeagueEnd))
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["date"] = [$"Pick a day from {MessageDate.Of(game.StageStart)}, when the Stage starts, to {MessageDate.Of(game.LeagueEnd)}, when the League ends."],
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
                    .SetProperty(g => g.DateSetById, request.Date is null ? (Guid?)null : playerId),
                cancellationToken);
        var moved = request.Date != game.Date || startTime != game.StartTime;
        if (moved)
        {
            // Every User's, read or not: the news of the new Date never reaches the User who set it. A Substitute's
            // being named says the Date too; one's not being needed doesn't, so it stays.
            await db.UserNotifications
                .Where(n => n.GameId == gameId
                    && (n.PlayerId == null || db.GameSubstitutes.Any(s => s.GameId == gameId && s.SubstitutePlayerId == n.PlayerId)))
                .ExecuteDeleteAsync(cancellationToken);
        }
        await game.CommitAsync(cancellationToken);

        Notification? news = (moved, request.Date, game.Date) switch
        {
            (true, { } agreed, _) => new GameDateAgreed(gameId, playerId, agreed, startTime, string.IsNullOrEmpty(court) ? null : court),
            (true, null, { } cleared) => new GameDateCleared(gameId, playerId, cleared, game.StartTime),
            _ => null,
        };
        if (news is not null)
        {
            notifier.Raise(
                news,
                NotificationAudience.HoldersOf(lineup.Plays.Select(e => e.PlayerId).Where(id => id != playerId), game.ClubId, userId));
        }

        return TypedResults.NoContent();
    }

    /// <summary>As entering a Score, worded for arranging the Game.</summary>
    private static ProblemHttpResult Refused(GameAnswer answer) => answer switch
    {
        { Verdict: GameVerdict.NotYours } => Refusals.Forbidden(
            RefusalCode.NotInGame, "Only a Player in this game can arrange it."),
        { Refusal: RefusalCode.NotPlayed } => Refusals.Conflict(
            RefusalCode.NotPlayed, "A manager marked this game as not played, so it isn't arranged."),
        { Refusal: RefusalCode.AlreadyScored } => Refusals.Conflict(
            RefusalCode.AlreadyScored, "This game has been played: it has a score."),
        { Refusal: RefusalCode.SideWithdrawn } => Refusals.Conflict(
            RefusalCode.SideWithdrawn, "Someone in this game has left the league, so it won't be played."),
        { Refusal: RefusalCode.StageClosed } => Refusals.Conflict(
            RefusalCode.StageClosed, "This game's Stage has closed, so it isn't arranged any more."),
        _ => throw new ArgumentException($"Not a refusal to arrange a Game: {answer}.", nameof(answer)),
    };
}
