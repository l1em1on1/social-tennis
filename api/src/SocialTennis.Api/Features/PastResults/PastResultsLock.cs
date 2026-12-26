using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// Two at once would both find none to replace, and one would fail on the index that allows one saved upload and one
/// preview. Giving an unclaimed Player to someone takes it as well, since saving and removing change them.
/// </summary>
internal static class PastResultsLock
{
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid clubId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.PastResults, clubId, cancellationToken);
}
