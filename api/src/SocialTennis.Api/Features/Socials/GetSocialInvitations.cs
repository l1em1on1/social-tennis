using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Emails only for a manager of the Club (ADR-0024). Kept while the Social isn't invitation only, for when it is again.
/// </summary>
public static class GetSocialInvitations
{
    public static async Task<Results<Ok<GetSocialInvitationsResponse>, NotFound>> HandleAsync(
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
        var players = await ClubMembers.Active(db)
            .Where(m => m.ClubId == clubId)
            .OrderBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Select(m => new SocialInvitee(
                m.PlayerId,
                m.Player.Name,
                emails ? m.Player.User!.Email : null,
                db.SocialInvitations.Any(i => i.SocialId == socialId && i.PlayerId == m.PlayerId)))
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(new GetSocialInvitationsResponse(players, new PageInfo(players.Count)));
    }
}
