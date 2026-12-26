using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Auth;

/// <summary>
/// Asking for a link takes it to count and insert as one step. Redeeming takes it so that two of the address's links
/// redeemed at once run one after the other: each would claim its own, then wait on the other's, a deadlock. An
/// advisory lock, not a row lock, because the address may have no User yet.
/// </summary>
internal static class AddressLock
{
    public static Task<IDbContextTransaction> BeginAsync(
        TennisDbContext db, string normalizedEmail, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.SignInLinks, normalizedEmail, cancellationToken);

    /// <summary>For deleting a User, which takes several in one transaction.</summary>
    public static Task TakeAsync(TennisDbContext db, string normalizedEmail, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.SignInLinks, normalizedEmail, cancellationToken);
}
