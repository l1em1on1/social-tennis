using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Roles;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// Giving it to someone without the League manager role gives them the role too, but only when a manager of the Club or
/// an Admin does.
/// </summary>
public static class AssignLeagueManager
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid userId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // The lock deleting a User takes first, and every role change.
        await using var transaction = await AdminRoleRules.LockRolesAsync(db, cancellationToken);
        var clubId = await db.Leagues.Where(l => l.Id == leagueId).Select(l => (Guid?)l.ClubId).SingleOrDefaultAsync(cancellationToken);
        if (clubId is null || !await db.Users.AnyAsync(u => u.Id == userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (!await ClubMembers.HasPlayerAsync(db, clubId.Value, userId, cancellationToken))
        {
            return ClubMembers.NotInClub();
        }

        var holdsRole = await db.ClubRoles.AnyAsync(
            r => r.ClubId == clubId && r.UserId == userId && (r.Kind == ClubRoleKind.Manager || r.Kind == ClubRoleKind.LeagueManager),
            cancellationToken);
        if (!holdsRole)
        {
            if (!await access.RunsClubAsync(user, clubId.Value, cancellationToken))
            {
                return Refusals.Conflict(
                    RefusalCode.NotALeagueManager,
                    title: "They aren't a league manager here, and only a manager of the club can make them one.");
            }

            db.ClubRoles.Add(new ClubRole
            {
                ClubId = clubId.Value,
                UserId = userId,
                Kind = ClubRoleKind.LeagueManager,
                GrantedAt = clock.GetUtcNow(),
            });
        }

        if (!await db.LeagueManagers.AnyAsync(m => m.LeagueId == leagueId && m.UserId == userId, cancellationToken))
        {
            db.LeagueManagers.Add(new LeagueManager { LeagueId = leagueId, UserId = userId, AssignedAt = clock.GetUtcNow() });
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
