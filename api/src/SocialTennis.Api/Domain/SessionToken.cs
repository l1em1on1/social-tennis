namespace SocialTennis.Api.Domain;

/// <summary>Stored hashed. The raw value is held by the BFF (HttpOnly cookie) and sent as a Bearer token.</summary>
public class SessionToken
{
    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    public required string TokenHash { get; set; }

    public DateTimeOffset ExpiresAt { get; set; }

    public DateTimeOffset? RevokedAt { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
