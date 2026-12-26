namespace SocialTennis.Api.Domain;

/// <summary>
/// The list is the Ins in <see cref="Position"/> order: each new answer takes the next, so someone replying In again
/// goes to the end. Places aren't stored: they're cut from its top on read (<see cref="SocialPlaces"/>). A guest has no
/// Player, and is always In.
/// </summary>
public class SocialReply
{
    public const int GuestNameMaxLength = Player.NameMaxLength;

    /// <summary>What a guest is called once their name is forgotten (ADR-0024).</summary>
    public const string ForgottenGuestName = "Guest";

    /// <summary>How long a guest's name is kept after their week (ADR-0024).</summary>
    public const int GuestNameMonths = 24;

    public Guid Id { get; set; }

    public Guid SocialId { get; set; }

    public DateOnly Date { get; set; }

    public SocialSession Session { get; set; } = null!;

    /// <summary>Null for a guest.</summary>
    public Guid? PlayerId { get; set; }

    public Player? Player { get; set; }

    /// <summary>Null for a Player, and once it's forgotten.</summary>
    public string? GuestName { get; set; }

    /// <summary>Null for a Player, whose Level in the Social's Club counts.</summary>
    public int? GuestLevel { get; set; }

    public SocialAnswer Answer { get; set; }

    /// <summary>Only where the week plays singles, and only with In or Maybe.</summary>
    public bool HappyToPlaySingles { get; set; }

    /// <summary>The list for an In, reply order for a Maybe.</summary>
    public int Position { get; set; }

    public DateTimeOffset RepliedAt { get; set; }
}
