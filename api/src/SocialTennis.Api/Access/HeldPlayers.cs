using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Access;

/// <summary>Which Players a User holds: the ones they act as.</summary>
internal static class HeldPlayers
{
    /// <summary>
    /// Whether this User holds this Player. Anything done as a Player asks it first, and answers a Player the User
    /// doesn't hold as if they weren't there.
    /// </summary>
    public static Task<bool> IsHeldByAsync(TennisDbContext db, Guid playerId, Guid userId, CancellationToken cancellationToken) =>
        db.Players.AnyAsync(p => p.Id == playerId && p.UserId == userId, cancellationToken);
}
