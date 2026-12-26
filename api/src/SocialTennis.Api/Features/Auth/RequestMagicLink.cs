using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Email;
using SocialTennis.Api.Features.Auth.Contracts;

namespace SocialTennis.Api.Features.Auth;

/// <summary>
/// Always 202, whether or not the address has an account or has used up its quota of live links: no user enumeration. A
/// 503 doesn't say whether there's an account either, since the email is sent with or without one. The User is created
/// when a link is redeemed, so an unanswered request leaves none behind.
/// </summary>
public static class RequestMagicLink
{
    public static async Task<Results<Accepted<MagicLinkResponse>, ProblemHttpResult>> HandleAsync(
        MagicLinkRequest request,
        HttpContext http,
        TennisDbContext db,
        IMagicLinkSender sender,
        MagicLinkCeiling ceiling,
        IOptions<AuthOptions> authOptions,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!ceiling.TryEnter())
        {
            return TypedResults.Problem(
                statusCode: StatusCodes.Status429TooManyRequests,
                title: "Too many sign-in requests.",
                detail: "Try again in a minute.");
        }

        var email = EmailAddress.Normalize(request.Email);
        var clientHash = Tokens.Hash(ClientAddress.KeyOf(http));
        var options = authOptions.Value;
        var now = clock.GetUtcNow();
        var requestKey = Tokens.NewToken();
        var answer = new MagicLinkResponse(requestKey, now.AddMinutes(options.MagicLinkLifetimeMinutes));

        // Count and insert as one step per address. Without the lock, two
        // requests could both count one short of the quota and both send.
        // Requests for the same address queue here; others are unaffected.
        await using var transaction = await AddressLock.BeginAsync(db, email, cancellationToken);

        var live = db.MagicLinkTokens.Where(t => t.Email == email && t.UsedAt == null && t.ExpiresAt > now);
        var liveFromEveryClient = await live.CountAsync(cancellationToken);
        var liveFromThisClient = await live.CountAsync(t => t.ClientHash == clientHash, cancellationToken);
        if (liveFromEveryClient >= options.MaxLiveMagicLinksPerAddress
            || liveFromThisClient >= options.MaxLiveMagicLinksPerAddressAndClient)
        {
            // A key like any other, that no email's code will ever work with.
            return TypedResults.Accepted((string?)null, answer);
        }

        var rawToken = Tokens.NewToken();
        var code = SignInCodes.New();
        var tokenId = Guid.NewGuid();
        db.MagicLinkTokens.Add(new MagicLinkToken
        {
            Id = tokenId,
            Email = email,
            ClientHash = clientHash,
            TokenHash = Tokens.Hash(rawToken),
            RequestHash = Tokens.Hash(requestKey),
            CodeHash = SignInCodes.Hash(requestKey, code),
            ExpiresAt = answer.ExpiresAt,
            CreatedAt = now,
        });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var link = $"{options.VerifyUrlBase}?token={Uri.EscapeDataString(rawToken)}";
        if (request.Join is { } join)
        {
            // Back to the join link that sent them here; the validator checked its shape.
            link += $"&join={Uri.EscapeDataString(join)}";
        }

        try
        {
            await sender.SendAsync(email, link, code, cancellationToken);
        }
        catch (Exception exception)
        {
            // However the send ended (refused, cancelled because the caller
            // went away, or a bug), the link reached nobody, so it must not
            // count against the address's quota. Not the request's
            // cancellation token: the caller may be the one who has gone.
            await db.MagicLinkTokens.Where(t => t.Id == tokenId).ExecuteDeleteAsync(CancellationToken.None);
            if (exception is not EmailDeliveryException)
            {
                throw;
            }

            return TypedResults.Problem(
                statusCode: StatusCodes.Status503ServiceUnavailable,
                title: "The sign-in email could not be sent.",
                detail: "Nothing was sent. Try again in a moment.");
        }

        return TypedResults.Accepted((string?)null, answer);
    }
}
