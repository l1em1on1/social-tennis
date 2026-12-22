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
        if (string.IsNullOrEmpty(request.RequestKey) || string.IsNullOrEmpty(request.Code))
        {
            return TypedResults.Unauthorized();
        }

        var requestHash = Tokens.Hash(request.RequestKey);
        var now = clock.GetUtcNow();

        // The try is counted before the code is looked at, by one conditional update saved at once: however many
        // arrive together, no more than the limit get to compare a code.
        var counted = await db.MagicLinkTokens
            .Where(t => t.RequestHash == requestHash && t.UsedAt == null && t.ExpiresAt > now && t.CodeTries < SignInCodes.MaxTries)
            .ExecuteUpdateAsync(set => set.SetProperty(t => t.CodeTries, t => t.CodeTries + 1), cancellationToken);
        if (counted != 1)
        {
            return TypedResults.Unauthorized();
        }

        var codeHash = SignInCodes.Hash(request.RequestKey, request.Code);
        var magicToken = await db.MagicLinkTokens
            .Where(t => t.RequestHash == requestHash && t.CodeHash == codeHash)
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
