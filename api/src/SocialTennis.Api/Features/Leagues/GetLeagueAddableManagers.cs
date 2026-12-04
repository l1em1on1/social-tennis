using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// Whom the caller could give the League to run (#341), one per login, each named by their Players in its Club, and
/// none who runs it already. A manager of the Club, or an Admin, may give it to anyone with a Player there, making them
/// a League manager, so sees them all, with their emails. Its own managers may add only the Club's League managers, so
/// see those, by name alone, as they see the members they could add (#220, ADR-0024).
/// </summary>
public static class GetLeagueAddableManagers
{
    public static async Task<Results<Ok<GetLeagueAddableManagersResponse>, NotFound>> HandleAsync(
        Guid leagueId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        CancellationToken cancellationToken)
    {
        var clubId = await db.Leagues.Where(l => l.Id == leagueId).Select(l => (Guid?)l.ClubId).SingleOrDefaultAsync(cancellationToken);
        if (clubId is null)
        {
            return TypedResults.NotFound();
        }

        var runsClub = await access.RunsClubAsync(user, clubId.Value, cancellationToken);
        var running = LeagueManagerList.Running(db, leagueId).Select(m => m.UserId);
        var members = db.ClubMemberships.Where(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Active
            && m.Player.UserId != null && !running.Contains(m.Player.UserId.Value));
        if (!runsClub)
        {
            members = members.Where(m => db.ClubRoles.Any(
                r => r.ClubId == clubId && r.UserId == m.Player.UserId && r.Kind == ClubRoleKind.LeagueManager));
        }

        var players = await members
            .OrderBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Select(m => new { UserId = m.Player.UserId!.Value, m.Player.Name, m.Player.User!.Email })
            .ToListAsync(cancellationToken);
        // By their first Player's name: a login's Players come in name order, so its first is where it's listed.
        LeagueAddableManager[] managers =
        [
            .. players
                .GroupBy(p => p.UserId)
                .Select(login => new LeagueAddableManager(login.Key, [.. login.Select(p => p.Name)], runsClub ? login.First().Email : null)),
        ];

        return TypedResults.Ok(new GetLeagueAddableManagersResponse(managers, new PageInfo(managers.Length)));
    }
}
