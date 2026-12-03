using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Roles;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's manager makes someone with a Player in the Club a Social manager
/// (#15, ADR-0038): they will run the Club's Socials they create or are given.
/// Until Socials exist the role is given, taken and listed, and lets them do
/// nothing else. A League manager keeps that role beside it; one of the Club's
/// managers is left as they are, since theirs covers it.
/// </summary>
public static class GrantSocialManagerRole
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid userId,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // The lock deleting a User takes first (#116), so a role can't be given to one as they go.
        await using var transaction = await AdminRoleRules.LockRolesAsync(db, cancellationToken);
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken)
            || !await db.Users.AnyAsync(u => u.Id == userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (!await ClubMembers.HasPlayerAsync(db, clubId, userId, cancellationToken))
        {
            return ClubMembers.NotInClub();
        }

        if (!await db.ClubRoles.AnyAsync(
                r => r.ClubId == clubId && r.UserId == userId && (r.Kind == ClubRoleKind.Manager || r.Kind == ClubRoleKind.SocialManager),
                cancellationToken))
        {
            db.ClubRoles.Add(new ClubRole
            {
                ClubId = clubId,
                UserId = userId,
                Kind = ClubRoleKind.SocialManager,
                GrantedAt = clock.GetUtcNow(),
            });
            await db.SaveChangesAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
