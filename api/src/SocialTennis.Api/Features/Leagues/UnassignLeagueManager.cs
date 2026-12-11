using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Roles;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// Takes a League from someone who runs it (#220, #341): a manager of its Club, an Admin, or another of its own
/// managers. Their role in the Club stays. A League's own manager can't take it from themselves (409
/// <c>self-removal</c>): a manager of the Club does that. One who doesn't run it changes nothing.
/// </summary>
public static class UnassignLeagueManager
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid userId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        CancellationToken cancellationToken)
    {
        await using var transaction = await AdminRoleRules.LockRolesAsync(db, cancellationToken);
        var clubId = await db.Leagues.Where(l => l.Id == leagueId).Select(l => (Guid?)l.ClubId).SingleOrDefaultAsync(cancellationToken);
        if (clubId is null || !await db.Users.AnyAsync(u => u.Id == userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (userId == user.UserId() && !await access.RunsClubAsync(user, clubId.Value, cancellationToken))
        {
            return Refusals.Conflict(
                RefusalCode.SelfRemoval,
                title: "You can't take yourself off it. A manager of the club can.");
        }

        await db.LeagueManagers
            .Where(m => m.LeagueId == leagueId && m.UserId == userId)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
