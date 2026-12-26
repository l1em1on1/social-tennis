namespace SocialTennis.Api.Domain;

/// <summary>
/// Kept as "off", as the User's other switches are, so nobody has a row to begin with. It outlives leaving the Club, so
/// someone who comes back isn't told again.
/// </summary>
public class SocialMute
{
    public Guid SocialId { get; set; }

    public Social Social { get; set; } = null!;

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;
}
