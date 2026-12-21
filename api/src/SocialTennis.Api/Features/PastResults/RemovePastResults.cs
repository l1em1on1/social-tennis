using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// An Admin removes an upload of the Club's Past results, saved or a preview, with its rows: the next nightly run no
/// longer counts them. Removing the saved one removes the Club's unclaimed Players too, which saving it made; one
/// claimed since stays. One gone already changes nothing.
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
        var upload = db.PastResultsUploads.Where(u => u.Id == uploadId && u.ClubId == clubId);
        if (await upload.AnyAsync(u => u.SavedAt != null, cancellationToken))
        {
            await UnclaimedPlayers.RemoveAsync(db, clubId, [], cancellationToken);
        }

        await upload.ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
