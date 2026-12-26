using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// Nothing is drawn or started again by it: only what's worked out after it reads the Rating switched to.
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
