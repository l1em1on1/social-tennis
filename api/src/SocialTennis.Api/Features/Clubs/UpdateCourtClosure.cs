using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>A Club's Manager changes the days one of its courts is closed: it reopens sooner, say, or stays shut longer.</summary>
public static class UpdateCourtClosure
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid courtId,
        Guid closureId,
        UpdateCourtClosureRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var updated = await db.CourtClosures
            .Where(c => c.Id == closureId && c.CourtId == courtId && db.Courts.Any(court => court.Id == courtId && court.ClubId == clubId))
            .ExecuteUpdateAsync(
                set => set.SetProperty(c => c.FirstDay, request.FirstDay).SetProperty(c => c.LastDay, request.LastDay),
                cancellationToken);
        return updated == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
