namespace SocialTennis.Api.Domain;

/// <summary>
/// Whether a Player hears that a Social's new weeks are open, and is waited for in them. No row until they first follow. An
/// unfollow keeps its row, so that a later In doesn't follow for them. It goes with their membership of the Club.
/// </summary>
public class SocialFollow
{
    public Guid SocialId { get; set; }

    public Social Social { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Guid ClubId { get; set; }

    public ClubMembership Membership { get; set; } = null!;

    public bool Following { get; set; }
}
