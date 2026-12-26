using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Clubs;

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
