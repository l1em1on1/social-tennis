using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// An Admin removes an upload of the Club's Past results, saved or a preview, with its rows: the next nightly run no
/// longer counts them. One gone already changes nothing.
/// </summary>
public static class RemovePastResults
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid uploadId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        await using var transaction = await PastResultsLock.BeginAsync(db, clubId, cancellationToken);
        await db.PastResultsUploads.Where(u => u.Id == uploadId && u.ClubId == clubId).ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
