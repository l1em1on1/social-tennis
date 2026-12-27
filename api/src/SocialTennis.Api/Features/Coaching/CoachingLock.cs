using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Coaching;

/// <summary>
/// Every change to a session or its weeks takes this first: a week's places are counted before one is taken, and its
/// row is made when it's needed.
/// </summary>
internal static class CoachingLock
{
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid sessionId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.Coaching, sessionId, cancellationToken);

    /// <summary>
    /// None, and no lock taken, for a Player the User doesn't hold. The admission lock first, so their membership can't
    /// go meanwhile.
    /// </summary>
    public static async Task<IDbContextTransaction?> BeginForOwnPlayerAsync(
        TennisDbContext db, Guid sessionId, Guid playerId, Guid userId, CancellationToken cancellationToken)
    {
        var email = await db.Players
            .Where(p => p.Id == playerId && p.UserId == userId)
            .Select(p => p.User!.Email)
            .SingleOrDefaultAsync(cancellationToken);
        if (email is null)
        {
            return null;
        }

        var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await ClubAdmission.TakeEmailLockAsync(db, email, cancellationToken);
        await AdvisoryLocks.TakeAsync(db, AdvisoryLock.Coaching, sessionId, cancellationToken);
        return transaction;
    }
}
