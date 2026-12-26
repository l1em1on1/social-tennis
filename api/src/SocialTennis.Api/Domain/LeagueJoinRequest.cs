namespace SocialTennis.Api.Domain;

/// <summary>
/// Kept once decided, so both sides can see the outcome, and a Player can't ask again after a rejection. A Manager can
/// still add them.
/// </summary>
public class LeagueJoinRequest
{
    public Guid LeagueId { get; set; }

    public League League { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    /// <summary>The partner didn't ask: a rejection stops only the Player who did.</summary>
    public Guid? PartnerId { get; set; }

    public Player? Partner { get; set; }

    public LeagueJoinRequestStatus Status { get; set; }

    public DateTimeOffset RequestedAt { get; set; }

    public DateTimeOffset? DecidedAt { get; set; }
}
