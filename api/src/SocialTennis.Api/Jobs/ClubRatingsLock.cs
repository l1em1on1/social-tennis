using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Jobs;

/// <summary>
/// Manual and nightly runs take this before reading results, so an older replay cannot finish last.
/// Deletion takes it first too, so a run cannot mix results from before and after a competition disappears.
/// </summary>
public static class ClubRatingsLock
{
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid clubId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.ClubRatings, clubId, cancellationToken);

    public static Task TakeAsync(TennisDbContext db, Guid clubId, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.ClubRatings, clubId, cancellationToken);
}
