using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Roles;

namespace SocialTennis.Api.Features.Clubs;

internal static class ClubRoleGrant
{
    /// <summary>One of the Club's managers is left as they are, since theirs covers it.</summary>
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> GiveAsync(
        ClubRoleKind kind,
        Guid clubId,
        Guid userId,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // The lock deleting a User takes first, so a role can't be given to one as they go.
        await using var transaction = await AdminRoleRules.LockRolesAsync(db, cancellationToken);
        if (!await ClubAndUserExistAsync(clubId, userId, db, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (!await ClubMembers.HasPlayerAsync(db, clubId, userId, cancellationToken))
        {
            return ClubMembers.NotInClub();
        }

        if (!await db.ClubRoles.AnyAsync(
                r => r.ClubId == clubId && r.UserId == userId && (r.Kind == ClubRoleKind.Manager || r.Kind == kind),
                cancellationToken))
        {
            db.ClubRoles.Add(new ClubRole
            {
                ClubId = clubId,
                UserId = userId,
                Kind = kind,
                GrantedAt = clock.GetUtcNow(),
            });
            await db.SaveChangesAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    /// <summary>Any other role held beside it stays.</summary>
    public static async Task<Results<NoContent, NotFound>> TakeAsync(
        ClubRoleKind kind,
        Guid clubId,
        Guid userId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var transaction = await AdminRoleRules.LockRolesAsync(db, cancellationToken);
        if (!await ClubAndUserExistAsync(clubId, userId, db, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        await db.ClubRoles
            .Where(r => r.ClubId == clubId && r.UserId == userId && r.Kind == kind)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<bool> ClubAndUserExistAsync(
        Guid clubId, Guid userId, TennisDbContext db, CancellationToken cancellationToken) =>
        await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken)
        && await db.Users.AnyAsync(u => u.Id == userId, cancellationToken);
}
