using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Auth.Contracts;

namespace SocialTennis.Api.Features.Auth;

/// <summary>
/// Signs in with the emailed link's token, if it's unused and unexpired. <see cref="SignIn"/> does the rest;
/// <see cref="RedeemSignInCode"/> is the same with the email's code.
/// </summary>
public static class RedeemMagicLink
{
    public static async Task<Results<Ok<RedeemMagicLinkResponse>, UnauthorizedHttpResult>> HandleAsync(
        RedeemMagicLinkRequest request,
        TennisDbContext db,
        IOptions<AuthOptions> authOptions,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // No body, or a null token, is just a link that doesn't work.
        if (string.IsNullOrEmpty(request.Token))
        {
            return TypedResults.Unauthorized();
        }

        var hash = Tokens.Hash(request.Token);
        var now = clock.GetUtcNow();
        var magicToken = await db.MagicLinkTokens
            .Where(t => t.TokenHash == hash && t.UsedAt == null && t.ExpiresAt > now)
            .Select(t => new { t.Id, t.Email })
            .SingleOrDefaultAsync(cancellationToken);

        if (magicToken is null)
        {
            return TypedResults.Unauthorized();
        }

        return await SignIn.CompleteAsync(db, magicToken.Id, magicToken.Email, authOptions.Value, now, cancellationToken) is { } session
            ? TypedResults.Ok(session)
            : TypedResults.Unauthorized();
    }
}
