namespace SocialTennis.Api.Domain;

/// <summary>
/// A User turned a Social's own notifications off: they aren't told when a week of it opens for replies, or needs players
/// (CONTEXT.md, Notification). Kept as "off", as the User's other switches are, so nobody has a row to begin with.
/// Deleted with the Social or the User. It outlives leaving the Club, so someone who comes back isn't told again.
/// </summary>
public class SocialMute
{
    public Guid SocialId { get; set; }

    public Social Social { get; set; } = null!;

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;
}
