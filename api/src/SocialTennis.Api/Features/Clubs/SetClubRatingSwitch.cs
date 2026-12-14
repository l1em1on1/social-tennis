using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's managers switch its Social draws and its League starts' proposed ladders to the Rating worked out from
/// results, or back to each member's Level (ADR-0044). Nothing is drawn or started again by it: what's worked out after it
/// reads the Rating switched to. The Ratings themselves, and who sees them, don't change.
/// </summary>
public static class SetClubRatingSwitch
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        SetClubRatingSwitchRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var switched = await db.Clubs
            .Where(c => c.Id == clubId)
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.UsesWorkedOutRating, request.UsesWorkedOutRating!.Value), cancellationToken);
        return switched == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
