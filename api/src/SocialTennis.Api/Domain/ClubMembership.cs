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
    /// The Player's Rating in this Club, <see cref="Player.MinRating"/> to <see cref="Player.MaxRating"/>, the higher the
    /// stronger: set by hand by its managers, never by the holder, and never derived from Level or results (ADR-0007).
    /// Each Club rates its own members, so a Player in two Clubs may have two (ADR-0044). It goes with the membership: a
    /// Player who leaves, or is removed, and comes back starts at <see cref="Player.DefaultRating"/> again.
    /// </summary>
    public int Rating { get; set; } = Player.DefaultRating;

    /// <summary>
    /// The Player's Rating in this Club worked out from results, beside the typed <see cref="Rating"/>: each night's run
    /// (<c>WorkOutRatingsJob</c>, ADR-0044) replaces the last. None until the first run after they joined. The Club's
    /// managers see it beside the typed one, and once the Club uses it (<see cref="Club.UsesWorkedOutRating"/>), it's the
    /// Rating its draws and proposed ladders read, and its managers' screens show.
    /// </summary>
    public int? WorkedOutRating { get; set; }
}
