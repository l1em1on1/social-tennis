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
/// A Social's invitations, for its managers: every member of its Club by name, each saying whether they're invited,
/// so its managers invite them or take them off. A Social manager sees names alone, and a manager of the Club their
/// emails too, as for a week's list (ADR-0024). Kept while the Social isn't invitation only, for when it is again.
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
        var players = await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Active)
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
