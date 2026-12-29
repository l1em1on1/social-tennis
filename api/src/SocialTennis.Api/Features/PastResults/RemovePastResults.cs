using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// A claimed player or one still needed by another upload stays.
/// </summary>
public static class RemovePastResults
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid? socialId,
        Guid uploadId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var transaction = await PastResultsLock.BeginAsync(db, clubId, cancellationToken);
        await ClubRatingsLock.TakeAsync(db, clubId, cancellationToken);
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId && (socialId == null || db.Socials.Any(s => s.ClubId == clubId && s.Id == socialId)), cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var upload = db.PastResultsUploads.Where(u => u.Id == uploadId && u.ClubId == clubId && u.SocialId == socialId);
        var saved = await upload.AnyAsync(u => u.SavedAt != null, cancellationToken);
        await upload.ExecuteDeleteAsync(cancellationToken);
        if (saved)
        {
            await UnclaimedPlayers.RemoveAsync(db, clubId, [], cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
