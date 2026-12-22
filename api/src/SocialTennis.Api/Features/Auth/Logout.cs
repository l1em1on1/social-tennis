using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Auth;

/// <summary>
/// Logout revokes the presented session server-side — the credential is dead
/// even if a copy of the cookie survives somewhere. The phone or browser it's
/// on gets no more notifications.
/// </summary>
public static class Logout
{
    public static async Task<NoContent> HandleAsync(
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var sessionId = user.SessionId();
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        // The session first: SetPushDevice holds its row while it adds the device.
        await db.SessionTokens
            .Where(s => s.Id == sessionId && s.RevokedAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(s => s.RevokedAt, clock.GetUtcNow()), cancellationToken);
        await db.PushDevices.Where(d => d.SessionTokenId == sessionId).ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return TypedResults.NoContent();
    }
}
