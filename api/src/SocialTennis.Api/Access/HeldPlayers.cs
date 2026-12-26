using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Access;

internal static class HeldPlayers
{
    /// <summary>
    /// Anything done as a Player asks this first, and answers a Player the User doesn't hold as if they weren't there.
    /// </summary>
    public static Task<bool> IsHeldByAsync(TennisDbContext db, Guid playerId, Guid userId, CancellationToken cancellationToken) =>
        db.Players.AnyAsync(p => p.Id == playerId && p.UserId == userId, cancellationToken);
}
