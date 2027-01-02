using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// Two uploads, or two saves, at once would both find none to replace, and one would fail on the index that allows one
/// saved upload and one preview. A removal takes it too, so a save never marks an upload removed meanwhile. So does
/// giving an unclaimed Player to someone or linking it to a member, since saving and removing change them.
/// </summary>
internal static class PastResultsLock
{
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid clubId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.PastResults, clubId, cancellationToken);
}
