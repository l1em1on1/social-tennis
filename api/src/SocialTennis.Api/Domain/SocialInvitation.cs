namespace SocialTennis.Api.Domain;

/// <summary>
/// A Player its managers invited to a Social (CONTEXT.md, Social): while the Social is invitation only, those invited
/// see it and reply to its weeks, whatever its limits, and nobody else but those who run it sees it. One list for the
/// series, whichever week. It stays while the Social isn't invitation only, unused. Deleted with the Social or the
/// Player, and when the Player leaves its Club or is removed (<see cref="Membership.ClubMembers.RemoveAsync"/>).
/// </summary>
public class SocialInvitation
{
    public Guid SocialId { get; set; }

    public Social Social { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    public DateTimeOffset InvitedAt { get; set; }
}
