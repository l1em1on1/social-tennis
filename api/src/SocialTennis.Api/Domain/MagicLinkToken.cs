namespace SocialTennis.Api.Domain;

/// <summary>
/// A single-use, expiring login token delivered by link to an email address.
/// Only the SHA-256 hash is stored; the raw token exists solely inside the
/// link. A token belongs to an address, not a User: the User is created when
/// a link is redeemed, so asking for a link creates nothing.
/// </summary>
public class MagicLinkToken
{
    public Guid Id { get; set; }

    /// <summary>The normalised address the link was sent to (<see cref="Authentication.EmailAddress.Normalize"/>).</summary>
    public required string Email { get; set; }

    /// <summary>
    /// SHA-256 hex of the requesting client's key (Authentication/ClientAddress.cs),
    /// so live links can be counted per address and client without storing
    /// the client's address itself.
    /// </summary>
    public required string ClientHash { get; set; }

    public required string TokenHash { get; set; }

    /// <summary>
    /// The hash of the request key given to the browser that asked, which the emailed code works only with. Null for a
    /// link an API from before codes made, during a release.
    /// </summary>
    public string? RequestHash { get; set; }

    /// <summary>The emailed code, hashed with the request key (<see cref="Authentication.SignInCodes.Hash"/>).</summary>
    public string? CodeHash { get; set; }

    /// <summary>How many codes have been tried with the request key, up to <see cref="Authentication.SignInCodes.MaxTries"/>.</summary>
    public int CodeTries { get; set; }

    public DateTimeOffset ExpiresAt { get; set; }

    /// <summary>Set on redemption — a used token can never redeem again.</summary>
    public DateTimeOffset? UsedAt { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
