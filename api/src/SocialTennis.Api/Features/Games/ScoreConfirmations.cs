using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>Written only under the League's results lock (<see cref="LockedGame"/>), as its Score is.</summary>
public static class ScoreConfirmations
{
    private static ProblemHttpResult NothingToAnswer() =>
        Refusals.Conflict(RefusalCode.NothingToAnswer, "The score has nothing for this side to answer.");

    private static ProblemHttpResult OtherSides() =>
        Refusals.Forbidden(RefusalCode.NotInGame, "The Player isn't on the other side.");

    /// <summary>
    /// A Player's Score asks the other side, afresh when it was changed. Takes back what was asked before, also in a
    /// League that has stopped asking.
    /// </summary>
    public static async Task AskAsync(
        TennisDbContext db, LockedGame game, int askedSide, DateTimeOffset now, CancellationToken cancellationToken)
    {
        await db.ScoreConfirmations.Where(c => c.GameId == game.Id).ExecuteDeleteAsync(cancellationToken);
        if (game.ConfirmScores)
        {
            db.ScoreConfirmations.Add(new ScoreConfirmation
            {
                GameId = game.Id,
                AskedSide = askedSide,
                AnswerBy = now.AddDays(ScoreConfirmation.DaysToAnswer),
            });
            await db.SaveChangesAsync(cancellationToken);
        }
    }

    /// <summary>A Manager's word settles it, the Score changed or kept. One the other side had confirmed stays theirs if kept.</summary>
    public static async Task SettleAsync(
        TennisDbContext db, Guid gameId, bool changed, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var confirmation = await db.ScoreConfirmations.SingleOrDefaultAsync(c => c.GameId == gameId, cancellationToken);
        if (confirmation is null || (!changed && confirmation is { AnsweredAt: not null, Proposed: null }))
        {
            return;
        }

        confirmation.Settle(now);
        await db.SaveChangesAsync(cancellationToken);
        await TakeBackNewsAsync(db, gameId, cancellationToken);
    }

    /// <summary>So nobody is asked about a Score that's settled.</summary>
    public static Task TakeBackNewsAsync(TennisDbContext db, Guid gameId, CancellationToken cancellationToken) =>
        db.UserNotifications.Where(n => n.GameId == gameId && n.PlayerId == null).TakeBackAsync(cancellationToken);

    /// <summary>A Stage that closes ends the asking, waiting or queried: the Score stands.</summary>
    public static Task TakeBackNewsOfStageAsync(TennisDbContext db, Guid stageId, CancellationToken cancellationToken) =>
        db.UserNotifications
            .Where(n => n.PlayerId == null && db.Games.Any(g => g.Id == n.GameId && g.StageId == stageId)
                && db.ScoreConfirmations.Any(c => c.GameId == n.GameId && (c.AnsweredAt == null || c.Proposed != null)))
            .TakeBackAsync(cancellationToken);

    /// <summary>Untracked, as the asking that may follow (<see cref="AskAsync"/>) replaces the row.</summary>
    public static Task<ScoreConfirmation?> ReadAsync(TennisDbContext db, Guid gameId, CancellationToken cancellationToken) =>
        db.ScoreConfirmations.AsNoTracking().SingleOrDefaultAsync(c => c.GameId == gameId, cancellationToken);

    /// <summary>
    /// The steps every answer shares: who may see and play it, then whether there's something for this Player to answer,
    /// as they saw it. Dispose the Game whatever it says.
    /// </summary>
    public static async Task<Answering> StartAsync(
        TennisDbContext db,
        ManagerAccess access,
        ClaimsPrincipal user,
        Guid gameId,
        Guid playerId,
        uint version,
        bool accepting,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        if (!await HeldPlayers.IsHeldByAsync(db, playerId, user.UserId(), cancellationToken)
            || await LockedGame.LockAsync(db, gameId, cancellationToken) is not { } game)
        {
            return new Answering(null, null, null, null);
        }

        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        var viewer = await GameAccess.ViewerAsync(db, access, user, game.LeagueId, lineup, cancellationToken);
        if (!viewer.Sees)
        {
            return new Answering(game, lineup, null, null);
        }

        // Whoever may answer a Score may correct one: the same states refuse both.
        var may = GameRules.For(GameOperation.CorrectScore, game.State, GameCaller.Player(viewer.Plays(playerId)));
        if (may.Verdict is not GameVerdict.Permitted)
        {
            return new Answering(game, lineup, null, GameRefusals.Of(may));
        }

        var confirmation = await db.ScoreConfirmations.SingleOrDefaultAsync(c => c.GameId == gameId, cancellationToken);
        var turn = confirmation?.TurnOf(lineup.SideOf(playerId)!.Value, now, game.State.StageClosed);
        var theirs = accepting ? turn is ScoreTurn.Decide : turn is ScoreTurn.Answer or ScoreTurn.Reconsider;
        var refused = confirmation?.StatusAt(now, game.State.StageClosed) switch
        {
            null or ScoreConfirmationStatus.Confirmed => NothingToAnswer(),
            ScoreConfirmationStatus.Waiting when accepting => NothingToAnswer(),
            _ when !theirs => OtherSides(),
            _ when confirmation!.Version != version => GameScores.ScoreChanged(),
            _ => null,
        };
        return new Answering(game, lineup, confirmation, refused);
    }
}

/// <summary>With neither a Confirmation nor a refusal, there's no such Game for this User.</summary>
public sealed record Answering(LockedGame? Game, GameLineup? Lineup, ScoreConfirmation? Confirmation, ProblemHttpResult? Refused) : IAsyncDisposable
{
    public ValueTask DisposeAsync() => Game?.DisposeAsync() ?? ValueTask.CompletedTask;
}
