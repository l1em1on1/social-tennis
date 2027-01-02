using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>
/// Every change to a Challenge takes this first, so two answers at once can't both miss that theirs was the last, and
/// none lands on one that has just ended.
/// </summary>
internal static class ChallengeLock
{
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid challengeId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.Challenge, challengeId, cancellationToken);

    public static Task TakeAsync(TennisDbContext db, Guid challengeId, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.Challenge, challengeId, cancellationToken);
}
