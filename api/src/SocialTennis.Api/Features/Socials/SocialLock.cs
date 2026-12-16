using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// One lock per Social, for it and its weeks. Every change to them takes it first: a week's row is made when it's
/// needed, so two changes to one week at once would both make it, and a change to the Social must see the weeks it
/// keeps as they are.
/// </summary>
internal static class SocialLock
{
    /// <summary>Opens a transaction holding the lock for this Social, released at commit or rollback.</summary>
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid socialId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.Social, socialId, cancellationToken);

    /// <summary>
    /// The same, for a manager putting a Player on a week's list: their holder's admission lock first, then the
    /// Social's, the order deleting an account takes them in. An add made while the account is being deleted waits,
    /// then finds the Player in no Club, as a League's add does. A Player's own reply locks through
    /// <see cref="BeginForOwnPlayerAsync"/>.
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
    /// The same, for a Player of the signed-in User's own: none, and no lock taken, for a Player that User doesn't hold.
    /// The caller still checks the Player under the lock, since the User may have been deleted meanwhile.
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

    /// <summary>The same lock, in a transaction already open: for account deletion, which takes several.</summary>
    public static Task TakeAsync(TennisDbContext db, Guid socialId, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.Social, socialId, cancellationToken);
}
