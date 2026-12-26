namespace SocialTennis.Api.Domain;

/// <summary>
/// Used up (deleted) as it lets a Player in, so it exists only while its email's User holds no Player.
/// </summary>
public class ClubInvite
{
    public Guid Id { get; set; }

    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    /// <summary>Normalized, like <see cref="User.Email"/>.</summary>
    public required string Email { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
