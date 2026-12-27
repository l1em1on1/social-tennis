using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Jobs;

/// <summary>
/// Both manual and nightly runs take this before reading results, so an older replay cannot finish last.
/// </summary>
public static class ClubRatingsLock
{
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid clubId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.ClubRatings, clubId, cancellationToken);
}
