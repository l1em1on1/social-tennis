namespace SocialTennis.Api.Domain;

/// <summary>
/// A Player in a Club, or asking to be. A Player may belong to more than one
/// Club, though in practice it is usually one (see CONTEXT.md).
/// </summary>
public class ClubMembership
{
    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    public ClubMembershipStatus Status { get; set; }

    /// <summary>When the Player asked to join, or was let in by an invite.</summary>
    public DateTimeOffset RequestedAt { get; set; }

    /// <summary>
    /// The Player's Level in this Club, <see cref="Player.MinLevel"/> to <see cref="Player.MaxLevel"/> with 5 the
    /// strongest; none until its managers give one (ADR-0038).
    /// Each Club sets its own, so a Player in two Clubs may have two. It goes with the membership: a Player who leaves,
    /// or is removed, and comes back starts without one.
    /// </summary>
    public int? Level { get; set; }

    /// <summary>
    /// The Player's Rating in this Club, worked out from results, starting at their <see cref="Level"/> (ADR-0044): each
    /// night's run (<c>WorkOutRatingsJob</c>) replaces the last, and a Level saved fits it at once, as the run will
    /// (<c>SetClubMemberLevel</c>). None until the first run after they joined. Each Club rates its own members, and it
    /// goes with the membership. Once the Club uses it (<see cref="Club.UsesWorkedOutRating"/>), it's the Rating its
    /// draws and proposed ladders read.
    /// </summary>
    /// <remarks>
    /// The table's <c>Rating</c> column, the number its managers once typed, is no longer mapped: it stays, with its
    /// default of 1, for the revision before while it serves on this schema (docs/architecture.md, "Release flow").
    /// </remarks>
    public int? WorkedOutRating { get; set; }
}
