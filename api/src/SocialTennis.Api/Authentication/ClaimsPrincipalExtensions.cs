using System.Security.Claims;

namespace SocialTennis.Api.Authentication;

public static class ClaimsPrincipalExtensions
{
    /// <summary>
    /// Only behind the fallback policy (ADR-0017), where the session scheme has always set the claim.
    /// </summary>
    public static Guid UserId(this ClaimsPrincipal user) =>
        Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new InvalidOperationException("The request has no signed-in User."));

    /// <summary>One browser's. Only behind the fallback policy, as <see cref="UserId"/>.</summary>
    public static Guid SessionId(this ClaimsPrincipal user) =>
        Guid.Parse(user.FindFirstValue(SessionTokenAuthenticationHandler.SessionIdClaim)
            ?? throw new InvalidOperationException("The request has no session."));
}
