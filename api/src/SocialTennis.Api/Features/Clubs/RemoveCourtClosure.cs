using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's Manager removes a closure of one of its courts: set by mistake, or called off. One already gone changes
/// nothing; a court that isn't the Club's is a 404.
/// </summary>
public static class RemoveCourtClosure
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid courtId,
        Guid closureId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await db.Courts.AnyAsync(court => court.Id == courtId && court.ClubId == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        await db.CourtClosures
            .Where(c => c.Id == closureId && c.CourtId == courtId)
            .ExecuteDeleteAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
