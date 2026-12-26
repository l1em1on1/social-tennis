using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games;

/// <summary>It counts for nothing, so it no longer holds up the Stage's close (CONTEXT.md, Void).</summary>
public static class VoidGame
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var game = await LockedGame.LockAsync(db, gameId, cancellationToken);
        if (game is null)
        {
            return TypedResults.NotFound();
        }

        var answer = GameRules.For(GameOperation.MarkNotPlayed, game.State, GameCaller.Manager);
        if (answer.Verdict is GameVerdict.AlreadySo)
        {
            return TypedResults.NoContent();
        }

        if (answer.Verdict is not GameVerdict.Permitted)
        {
            return GameScores.Refused(answer);
        }

        var userId = user.UserId();
        var now = clock.GetUtcNow();
        await db.Games
            .Where(g => g.Id == gameId)
            .ExecuteUpdateAsync(set => set.SetProperty(g => g.VoidedAt, now).SetProperty(g => g.VoidedByUserId, userId), cancellationToken);
        await game.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
