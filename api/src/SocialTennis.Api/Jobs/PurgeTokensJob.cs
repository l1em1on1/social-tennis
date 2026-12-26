using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Jobs;

/// <summary>A link that's used or expired, or a session that's expired or revoked, can never let anyone in again.</summary>
public sealed class PurgeTokensJob(TennisDbContext db, TimeProvider clock, ILogger<PurgeTokensJob> logger) : IJob
{
    public string Name => "purge-tokens";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();

        var links = await db.MagicLinkTokens
            .Where(t => t.UsedAt != null || t.ExpiresAt <= now)
            .ExecuteDeleteAsync(cancellationToken);
        var sessions = await db.SessionTokens
            .Where(s => s.RevokedAt != null || s.ExpiresAt <= now)
            .ExecuteDeleteAsync(cancellationToken);

        logger.LogInformation(
            "Purged {Links} spent sign-in links and {Sessions} ended sessions.", links, sessions);
    }
}
