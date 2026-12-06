using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// A Manager marks a Game not played (see CONTEXT.md, Void; #10): it counts
/// for nothing, and takes no Score, so it no longer holds up the Stage's
/// close. Marking it again changes nothing.
/// </summary>
/// <remarks>
/// Managers only, by the routing table's policy (ADR-0017). No such Game: 404. Otherwise <see cref="GameRules"/>: a
/// Game with a Score, or a closed Stage: 409 <c>already-scored</c> or <c>stage-closed</c>, in that order.
/// </remarks>
public static class VoidGame
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var game = await GameScores.LockAsync(db, gameId, cancellationToken);
        if (game is null)
        {
            return TypedResults.NotFound();
        }

        var answer = GameRules.For(GameOperation.MarkNotPlayed, game.State, GameCaller.Manager);
        if (answer.Verdict is GameVerdict.AlreadySo)
        {
            // Marked already: the earlier mark stays as it was.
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
