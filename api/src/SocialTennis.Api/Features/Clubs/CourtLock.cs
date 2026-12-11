using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// One lock per court, for changing it (#352): without it, two changes at once could both enable it from what they read.
/// </summary>
internal static class CourtLock
{
    /// <summary>Opens a transaction holding the court's lock, released at commit or rollback.</summary>
    public static Task<IDbContextTransaction> BeginAsync(TennisDbContext db, Guid courtId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.Court, courtId, cancellationToken);
}
