using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Whom the Social could be given to (#341): its Club's Social managers with a Player there who don't run it yet, one
/// per login, each named by their Players in the Club. The same for a manager of the Club and its own managers, since
/// a Social is given only to a Social manager; a manager of the Club sees their emails too (ADR-0024).
/// </summary>
public static class GetSocialAddableManagers
{
    public static async Task<Results<Ok<GetSocialAddableManagersResponse>, NotFound>> HandleAsync(
        Guid socialId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        CancellationToken cancellationToken)
    {
        var clubId = await db.Socials.Where(s => s.Id == socialId).Select(s => (Guid?)s.ClubId).SingleOrDefaultAsync(cancellationToken);
        if (clubId is null)
        {
            return TypedResults.NotFound();
        }

        var emails = await access.RunsClubAsync(user, clubId.Value, cancellationToken);
        var players = await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Active && m.Player.UserId != null
                && db.ClubRoles.Any(r => r.ClubId == clubId && r.UserId == m.Player.UserId && r.Kind == ClubRoleKind.SocialManager)
                && !db.SocialManagers.Any(s => s.SocialId == socialId && s.UserId == m.Player.UserId))
            .OrderBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Select(m => new { UserId = m.Player.UserId!.Value, m.Player.Name, m.Player.User!.Email })
            .ToListAsync(cancellationToken);
        // By their first Player's name: a login's Players come in name order, so its first is where it's listed.
        SocialAddableManager[] managers =
        [
            .. players
                .GroupBy(p => p.UserId)
                .Select(login => new SocialAddableManager(login.Key, [.. login.Select(p => p.Name)], emails ? login.First().Email : null)),
        ];

        return TypedResults.Ok(new GetSocialAddableManagersResponse(managers, new PageInfo(managers.Length)));
    }
}
