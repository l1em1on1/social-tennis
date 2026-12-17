using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// An Admin saves the Club's preview of Past results, replacing the upload saved before: the next nightly run counts its
/// rows. By its id, so what's saved is the preview the Admin looked over, not one uploaded since. Saved already, it
/// stays as it is.
/// </summary>
public static class SavePastResults
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid uploadId,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await PastResultsLock.BeginAsync(db, clubId, cancellationToken);
        var upload = await db.PastResultsUploads
            .Where(u => u.Id == uploadId && u.ClubId == clubId)
            .Select(u => new { u.SavedAt })
            .SingleOrDefaultAsync(cancellationToken);
        if (upload is null)
        {
            return TypedResults.NotFound();
        }

        if (upload.SavedAt is null)
        {
            await db.PastResultsUploads.Where(u => u.ClubId == clubId && u.SavedAt != null).ExecuteDeleteAsync(cancellationToken);
            var now = clock.GetUtcNow();
            await db.PastResultsUploads
                .Where(u => u.Id == uploadId)
                .ExecuteUpdateAsync(set => set.SetProperty(u => u.SavedAt, now), cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
