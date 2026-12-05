using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's courts (#352), by number, disabled ones too: for its Managers to list and change, and for its Socials'
/// managers to pick from. Its members see them as well, as they see its Socials.
/// </summary>
public static class GetClubCourts
{
    public static async Task<Results<Ok<GetClubCourtsResponse>, NotFound>> HandleAsync(
        Guid clubId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var courts = await db.Courts
            .Where(c => c.ClubId == clubId)
            .OrderBy(c => c.Number)
            .Select(c => new ClubCourt(c.Id, c.Number, c.Surface, c.Lights, c.DisabledAt != null))
            .ToListAsync(cancellationToken);
        return TypedResults.Ok(new GetClubCourtsResponse(courts, new PageInfo(courts.Count)));
    }
}
