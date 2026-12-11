using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>The emails a Club's managers have pre-approved that haven't let anyone in yet, for those managers.</summary>
public static class GetClubInvites
{
    public static async Task<Results<Ok<GetClubInvitesResponse>, NotFound>> HandleAsync(
        Guid clubId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var invites = await db.ClubInvites
            .Where(i => i.ClubId == clubId)
            .OrderBy(i => i.Email)
            .Select(i => new ClubInviteSummary(i.Id, i.Email, i.CreatedAt))
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(new GetClubInvitesResponse(invites, new PageInfo(invites.Count)));
    }
}
