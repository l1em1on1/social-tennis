namespace SocialTennis.Api.Domain;

public class ClubMembership
{
    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    public ClubMembershipStatus Status { get; set; }

    /// <summary>When they asked, or were let in by an invite.</summary>
    public DateTimeOffset RequestedAt { get; set; }

    /// <summary>
    /// Null until the Club's managers give one: each Club sets its own. It goes with the membership.
    /// </summary>
    public int? Level { get; set; }

    /// <summary>Null until the first ratings calculation after they joined. It goes with the membership.</summary>
    public int? WorkedOutRating { get; set; }
}
