namespace SocialTennis.Api.Domain;

/// <summary>
/// One list for the series, whichever week. It stays while the Social isn't invitation only, unused. It goes as the
/// Player leaves the Club (<see cref="Membership.ClubMembers.RemoveAsync"/>).
/// </summary>
public class SocialInvitation
{
    public Guid SocialId { get; set; }

    public Social Social { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    public DateTimeOffset InvitedAt { get; set; }
}
