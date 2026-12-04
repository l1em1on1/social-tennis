using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Roles;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// Gives someone this League to run (#220, #341), beside whoever runs it: always someone with a Player in its Club.
/// A League counts only while they hold the League manager role there, so a manager of the Club, or an Admin, who
/// gives it to someone without the role gives them the role too (a Club manager's covers it). The League's own
/// managers add only someone who holds it already, else a 409 <c>not-a-league-manager</c>, and never give it. Giving
/// it again changes nothing.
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
        // The lock deleting a User takes first (#116), and every role change: a League can't be given to one as they
        // go, nor the role taken as it's checked.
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
                return TypedResults.Problem(
                    statusCode: StatusCodes.Status409Conflict,
                    type: "not-a-league-manager",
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
