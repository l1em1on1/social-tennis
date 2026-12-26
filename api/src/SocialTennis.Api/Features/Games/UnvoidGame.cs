using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games;

public static class UnvoidGame
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var game = await LockedGame.LockAsync(db, gameId, cancellationToken);
        if (game is null)
        {
            return TypedResults.NotFound();
        }

        var answer = GameRules.For(GameOperation.UndoNotPlayed, game.State, GameCaller.Manager);
        if (answer.Verdict is GameVerdict.AlreadySo)
        {
            return TypedResults.NoContent();
        }

        if (answer.Verdict is not GameVerdict.Permitted)
        {
            return GameScores.Refused(answer);
        }

        await db.Games
            .Where(g => g.Id == gameId)
            .ExecuteUpdateAsync(set => set.SetProperty(g => g.VoidedAt, (DateTimeOffset?)null).SetProperty(g => g.VoidedByUserId, (Guid?)null), cancellationToken);
        await game.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
