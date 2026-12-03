using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.Features.Players;

/// <summary>
/// A Club manager gives a Player a Level, or takes it away (#15, ADR-0038): the
/// club's grouping, 1 to 5 with 5 the strongest, which says who a Social is for.
/// The holder sees it, and doesn't set it.
/// </summary>
public static class SetPlayerLevel
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid playerId,
        SetPlayerLevelRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var updated = await db.Players
            .Where(p => p.Id == playerId)
            .ExecuteUpdateAsync(player => player.SetProperty(p => p.Level, request.Level), cancellationToken);
        return updated == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
