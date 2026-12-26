using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Every change to a Social or its weeks takes this first: a week's row is made when it's needed, so two changes to one
/// week at once would both make it.
/// </summary>
internal static class SocialLock
{
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid socialId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.Social, socialId, cancellationToken);

    /// <summary>
    /// The holder's admission lock first, then the Social's, the order deleting an account takes them in: an add made
    /// meanwhile waits, then finds the Player in no Club.
    /// </summary>
    public static async Task<IDbContextTransaction> BeginForPlayerAsync(
        TennisDbContext db, Guid socialId, Guid playerId, CancellationToken cancellationToken)
    {
        var email = await db.Players
            .Where(p => p.Id == playerId && p.User != null)
            .Select(p => p.User!.Email)
            .SingleOrDefaultAsync(cancellationToken);
        return await BeginForEmailAsync(db, socialId, email, cancellationToken);
    }

    /// <summary>
    /// None, and no lock taken, for a Player the User doesn't hold. The caller still checks the Player under the lock,
    /// since the User may have been deleted meanwhile.
    /// </summary>
    public static async Task<IDbContextTransaction?> BeginForOwnPlayerAsync(
        TennisDbContext db, Guid socialId, Guid playerId, Guid userId, CancellationToken cancellationToken)
    {
        var email = await db.Players
            .Where(p => p.Id == playerId && p.UserId == userId)
            .Select(p => p.User!.Email)
            .SingleOrDefaultAsync(cancellationToken);
        return email is null ? null : await BeginForEmailAsync(db, socialId, email, cancellationToken);
    }

    private static async Task<IDbContextTransaction> BeginForEmailAsync(
        TennisDbContext db, Guid socialId, string? email, CancellationToken cancellationToken)
    {
        var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        if (email is not null)
        {
            await ClubAdmission.TakeEmailLockAsync(db, email, cancellationToken);
        }

        await TakeAsync(db, socialId, cancellationToken);
        return transaction;
    }

    /// <summary>For account deletion, which takes several in one transaction.</summary>
    public static Task TakeAsync(TennisDbContext db, Guid socialId, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.Social, socialId, cancellationToken);
}
