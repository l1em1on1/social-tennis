using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Notifications.Contracts;

namespace SocialTennis.Api.Features.Notifications;

/// <summary>A device already on under another session, or another User, becomes this one's.</summary>
public static class SetPushDevice
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        SetPushDeviceRequest request, ClaimsPrincipal user, TennisDbContext db, CancellationToken cancellationToken)
    {
        var (userId, sessionId) = (user.UserId(), user.SessionId());
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        // Held to the end: signing out waits and then deletes the device, or went first and there's no session here.
        // It also keeps two of these at once from leaving the session two devices.
        var live = await db.SessionTokens
            .FromSql($"""SELECT * FROM "SessionTokens" WHERE "Id" = {sessionId} AND "RevokedAt" IS NULL FOR UPDATE""")
            .AsNoTracking()
            .ToListAsync(cancellationToken);
        if (live.Count == 0)
        {
            return TypedResults.NotFound();
        }

        await db.PushDevices
            .Where(d => d.SessionTokenId == sessionId && d.Endpoint != request.Endpoint)
            .ExecuteDeleteAsync(cancellationToken);
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO "PushDevices" ("Id", "UserId", "SessionTokenId", "Endpoint", "PublicKey", "AuthSecret")
            VALUES (gen_random_uuid(), {userId}, {sessionId}, {request.Endpoint}, {request.P256dh}, {request.Auth})
            ON CONFLICT ("Endpoint") DO UPDATE SET
                "UserId" = EXCLUDED."UserId",
                "SessionTokenId" = EXCLUDED."SessionTokenId",
                "PublicKey" = EXCLUDED."PublicKey",
                "AuthSecret" = EXCLUDED."AuthSecret"
            """,
            cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
