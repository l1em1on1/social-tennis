using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.Features.Socials;

public static class DeleteSocial
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId, Guid socialId, TennisDbContext db, CancellationToken cancellationToken)
    {
        await using var transaction = await ClubRatingsLock.BeginAsync(db, clubId, cancellationToken);
        await SocialLock.TakeAsync(db, socialId, cancellationToken);

        var removed = await db.Socials
            .Where(item => item.ClubId == clubId && item.Id == socialId)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return removed == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
