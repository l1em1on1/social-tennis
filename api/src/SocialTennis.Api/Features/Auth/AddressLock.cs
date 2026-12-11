using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Auth;

/// <summary>
/// One lock per email address for its sign-in links (#108). Asking for a link
/// takes it to count and insert as one step; redeeming takes it so that two of
/// the address's links redeemed at once run one after the other. Without it
/// each would claim its own link and then wait on the other's while using up
/// the address's other links: a deadlock, which Postgres ends by failing one.
/// An advisory lock, not a row lock, because the address may have no User yet.
/// </summary>
internal static class AddressLock
{
    /// <summary>Opens a transaction holding the lock for this address, released at commit or rollback.</summary>
    public static Task<IDbContextTransaction> BeginAsync(
        TennisDbContext db, string normalizedEmail, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.SignInLinks, normalizedEmail, cancellationToken);

    /// <summary>Takes this address's lock in the transaction already open, as deleting a User does (#116).</summary>
    public static Task TakeAsync(TennisDbContext db, string normalizedEmail, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.SignInLinks, normalizedEmail, cancellationToken);
}
