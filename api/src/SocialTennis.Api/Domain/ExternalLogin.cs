namespace SocialTennis.Api.Domain;

/// <summary>Readiness for OAuth/OIDC (ADR-0004). Unused in v1: no provider ships.</summary>
public class ExternalLogin
{
    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    public required string Provider { get; set; }

    public required string Subject { get; set; }
}
