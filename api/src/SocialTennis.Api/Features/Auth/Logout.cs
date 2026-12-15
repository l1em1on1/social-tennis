using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Auth;

/// <summary>
/// Logout revokes the presented session server-side — the credential is dead
/// even if a copy of the cookie survives somewhere.
/// </summary>
public static class Logout
{
    public static async Task<NoContent> HandleAsync(
        HttpContext context,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // The route needs a signed-in User, so the session scheme has already read this header as a Bearer token.
        string header = context.Request.Headers.Authorization!;
        var hash = Tokens.Hash(header["Bearer ".Length..].Trim());
        var session = await db.SessionTokens
            .SingleOrDefaultAsync(s => s.TokenHash == hash && s.RevokedAt == null, cancellationToken);
        if (session is not null)
        {
            session.RevokedAt = clock.GetUtcNow();
            await db.SaveChangesAsync(cancellationToken);
        }

        return TypedResults.NoContent();
    }
}
