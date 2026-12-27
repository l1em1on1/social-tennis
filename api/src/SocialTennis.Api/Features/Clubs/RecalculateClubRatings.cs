using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.Features.Clubs;

public static class RecalculateClubRatings
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        TennisDbContext db,
        WorkOutRatingsJob ratings,
        CancellationToken cancellationToken)
    {
        var timeZone = await db.Clubs.Where(c => c.Id == clubId).Select(c => c.TimeZone).SingleOrDefaultAsync(cancellationToken);
        if (timeZone is null)
        {
            return TypedResults.NotFound();
        }

        await ratings.RateAsync(clubId, timeZone, cancellationToken);
        return TypedResults.NoContent();
    }
}
