using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth.Contracts;

namespace SocialTennis.Api.Features.Auth;

/// <summary>
/// What redeeming an emailed link or its code comes to. Single use is enforced here: what was emailed dies, and an
/// opaque session credential replaces it. It is also where a User is created, by an address's first sign-in.
/// </summary>
internal static class SignIn
{
    /// <returns>The new session, or null when the link or its code has been used in the meantime.</returns>
    public static async Task<RedeemMagicLinkResponse?> CompleteAsync(
        TennisDbContext db, Guid tokenId, string email, AuthOptions options, DateTimeOffset now, CancellationToken cancellationToken)
    {
        await using var transaction = await AddressLock.BeginAsync(db, email, cancellationToken);

        // Claimed by one conditional update, so two redemptions at the same
        // moment can't both pass their caller's check and mint two sessions: the
        // second waits on the row, then finds UsedAt set and updates nothing.
        var claimed = await db.MagicLinkTokens
            .Where(t => t.Id == tokenId && t.UsedAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(t => t.UsedAt, now), cancellationToken);
        if (claimed != 1)
        {
            return null;
        }

        // The address's other unused links go with it: signing in with one
        // link leaves no other way in lying in the inbox.
        await db.MagicLinkTokens
            .Where(t => t.Email == email && t.UsedAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(t => t.UsedAt, now), cancellationToken);

        var userId = await UserAccounts.EnsureAsync(db, email, now, cancellationToken);

        // Retention counts from here (ADR-0024). Only here: a User row
        // can exist before anyone has signed in as it.
        await db.Users
            .Where(u => u.Id == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(u => u.LastSignedInAt, now), cancellationToken);

        var rawSession = Tokens.NewToken();
        var expiresAt = now.AddDays(options.SessionLifetimeDays);
        db.SessionTokens.Add(new SessionToken
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            TokenHash = Tokens.Hash(rawSession),
            ExpiresAt = expiresAt,
            CreatedAt = now,
        });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return new RedeemMagicLinkResponse(rawSession, expiresAt);
    }
}
