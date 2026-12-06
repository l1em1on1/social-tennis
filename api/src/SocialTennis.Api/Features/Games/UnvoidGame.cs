using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// A Manager undoes marking a Game not played (#10), while its Stage is
/// open: it can be scored again, and holds up the close until it is or is
/// marked again. Undoing one that isn't marked changes nothing.
/// </summary>
/// <remarks>
/// Managers only, by the routing table's policy. No such Game: 404. Otherwise <see cref="GameRules"/>: a closed Stage,
/// 409 <c>stage-closed</c>.
/// </remarks>
public static class UnvoidGame
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var game = await GameScores.LockAsync(db, gameId, cancellationToken);
        if (game is null)
        {
            return TypedResults.NotFound();
        }

        var answer = GameRules.For(GameOperation.UndoNotPlayed, game.State, GameCaller.Manager);
        if (answer.Verdict is GameVerdict.AlreadySo)
        {
            // Not marked: nothing to undo.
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
