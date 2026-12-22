using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Auth.Contracts;

namespace SocialTennis.Api.Features.Auth;

/// <summary>
/// Signs in with the emailed code in place of the link, from the browser that asked for it. One answer, 401, for a
/// wrong code, a used or expired one, too many tries or another browser's: none says which.
/// </summary>
public static class RedeemSignInCode
{
    public static async Task<Results<Ok<RedeemMagicLinkResponse>, UnauthorizedHttpResult>> HandleAsync(
        RedeemSignInCodeRequest request,
        TennisDbContext db,
        IOptions<AuthOptions> authOptions,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // Null when the body leaves them out.
        if (request.RequestKeys is null || string.IsNullOrEmpty(request.Code))
        {
            return TypedResults.Unauthorized();
        }

        var now = clock.GetUtcNow();
        foreach (var requestKey in request.RequestKeys.Where(key => !string.IsNullOrEmpty(key)).Take(SignInCodes.MaxRequests))
        {
            // The try is counted before the code is looked at, by one conditional update saved at once: however many
            // arrive together, no more than the limit get to compare a code. Each request counts its own.
            var requestHash = Tokens.Hash(requestKey);
            var counted = await db.MagicLinkTokens
                .Where(t => t.RequestHash == requestHash && t.UsedAt == null && t.ExpiresAt > now && t.CodeTries < SignInCodes.MaxTries)
                .ExecuteUpdateAsync(set => set.SetProperty(t => t.CodeTries, t => t.CodeTries + 1), cancellationToken);
            if (counted != 1)
            {
                continue;
            }

            var codeHash = SignInCodes.Hash(requestKey, request.Code);
            var magicToken = await db.MagicLinkTokens
                .Where(t => t.RequestHash == requestHash && t.CodeHash == codeHash)
                .Select(t => new { t.Id, t.Email })
                .SingleOrDefaultAsync(cancellationToken);
            if (magicToken is null)
            {
                continue;
            }

            return await SignIn.CompleteAsync(db, magicToken.Id, magicToken.Email, authOptions.Value, now, cancellationToken) is { } session
                ? TypedResults.Ok(session)
                : TypedResults.Unauthorized();
        }

        return TypedResults.Unauthorized();
    }
}
