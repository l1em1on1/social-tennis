using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>A Club's Manager removes a closure of one of its courts: set by mistake, or called off.</summary>
public static class RemoveCourtClosure
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid courtId,
        Guid closureId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var removed = await db.CourtClosures
            .Where(c => c.Id == closureId && c.CourtId == courtId && db.Courts.Any(court => court.Id == courtId && court.ClubId == clubId))
            .ExecuteDeleteAsync(cancellationToken);
        return removed == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
