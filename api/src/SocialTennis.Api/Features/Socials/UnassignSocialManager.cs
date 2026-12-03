using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Roles;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A manager of the Social's Club takes it from a Social manager who runs it (#15). Their role stays, with the other
/// Socials they run. One who doesn't run it changes nothing.
/// </summary>
public static class UnassignSocialManager
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid socialId,
        Guid userId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var transaction = await AdminRoleRules.LockRolesAsync(db, cancellationToken);
        if (!await db.Socials.AnyAsync(s => s.Id == socialId, cancellationToken)
            || !await db.Users.AnyAsync(u => u.Id == userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        await db.SocialManagers
            .Where(m => m.SocialId == socialId && m.UserId == userId)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
