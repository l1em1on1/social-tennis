using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Roles;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Gives the Social to a Social manager of its Club to run (#15), beside whoever runs it: a manager of the Club, an
/// Admin, or one of its own Social managers (#341). Only to someone who holds the role, else a 409
/// <c>not-a-social-manager</c>: nobody is given the role this way. They run it while they hold the role. Giving it
/// again changes nothing, and so does giving it to one of the Club's managers, who run every Social already.
/// </summary>
public static class AssignSocialManager
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        Guid userId,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // The lock every role change takes, and deleting a User first (#116), so the role can't go as it's given.
        await using var transaction = await AdminRoleRules.LockRolesAsync(db, cancellationToken);
        var clubId = await db.Socials.Where(s => s.Id == socialId).Select(s => (Guid?)s.ClubId).SingleOrDefaultAsync(cancellationToken);
        if (clubId is null || !await db.Users.AnyAsync(u => u.Id == userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var roles = await db.ClubRoles.Where(r => r.ClubId == clubId && r.UserId == userId).Select(r => r.Kind).ToListAsync(cancellationToken);
        if (roles.Contains(ClubRoleKind.Manager))
        {
            return TypedResults.NoContent();
        }

        if (!roles.Contains(ClubRoleKind.SocialManager))
        {
            return TypedResults.Problem(
                statusCode: StatusCodes.Status409Conflict,
                type: "not-a-social-manager",
                title: "They aren't a social manager here, and only a manager of the club can make them one.");
        }

        if (!await db.SocialManagers.AnyAsync(m => m.SocialId == socialId && m.UserId == userId, cancellationToken))
        {
            db.SocialManagers.Add(new SocialManager { SocialId = socialId, UserId = userId, AssignedAt = clock.GetUtcNow() });
            await db.SaveChangesAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
