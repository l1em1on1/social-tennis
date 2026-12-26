namespace SocialTennis.Api.Domain;

/// <summary>
/// Only the hash is stored: the raw token exists solely inside the link. It belongs to an address, not a User, so
/// asking for a link creates nothing.
/// </summary>
public class MagicLinkToken
{
    public Guid Id { get; set; }

    /// <summary>Normalized (<see cref="Authentication.EmailAddress.Normalize"/>).</summary>
    public required string Email { get; set; }

    /// <summary>
    /// SHA-256 hex, so live links can be counted per client without storing the client's address itself.
    /// </summary>
    public required string ClientHash { get; set; }

    public required string TokenHash { get; set; }

    /// <summary>
    /// The hash of the request key given to the browser that asked, which the emailed code works only with. Null for a
    /// link an API from before codes made, during a release.
    /// </summary>
    public string? RequestHash { get; set; }

    /// <summary>Hashed with the request key (<see cref="Authentication.SignInCodes.Hash"/>).</summary>
    public string? CodeHash { get; set; }

    public int CodeTries { get; set; }

    public DateTimeOffset ExpiresAt { get; set; }

    /// <summary>Set on redemption — a used token can never redeem again.</summary>
    public DateTimeOffset? UsedAt { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
