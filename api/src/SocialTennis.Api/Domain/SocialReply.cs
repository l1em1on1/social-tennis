namespace SocialTennis.Api.Domain;

/// <summary>
/// One name on a week of a Social (ADR-0038): a Player's reply (CONTEXT.md, RSVP), theirs or one a manager
/// made by adding them, or a guest the manager added by name (CONTEXT.md, Guest). It belongs to the week's row
/// (<see cref="SocialSession"/>), which is made when the first one comes, and goes with it.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>The list</b> is the Ins in <see cref="Position"/> order. Each new answer takes the next position, so the
/// list is in reply order, someone replying In again goes to the end, and a Maybe is shown in reply order too. The
/// manager's reorder numbers the Ins again.</item>
/// <item><b>Places aren't stored:</b> they are cut from the top of the list by the week's courts on read
/// (<see cref="SocialPlaces"/>), so they follow the courts.</item>
/// <item><b>A guest</b> has no Player: a name, kept for <see cref="GuestNameMonths"/> months after the week and then
/// forgotten (shown as <see cref="ForgottenGuestName"/>), and a Rating, or a Level once the Club uses the worked-out
/// Rating. A guest is always In.</item>
/// </list>
/// </remarks>
public class SocialReply
{
    public const int GuestNameMaxLength = Player.NameMaxLength;

    /// <summary>What a guest is called once their name is forgotten (ADR-0024).</summary>
    public const string ForgottenGuestName = "Guest";

    /// <summary>How long a guest's name is kept after their week (ADR-0024).</summary>
    public const int GuestNameMonths = 24;

    public Guid Id { get; set; }

    public Guid SocialId { get; set; }

    /// <summary>The week's date: with <see cref="SocialId"/>, the week's row.</summary>
    public DateOnly Date { get; set; }

    public SocialSession Session { get; set; } = null!;

    /// <summary>The Player who replied or was added; none for a guest.</summary>
    public Guid? PlayerId { get; set; }

    public Player? Player { get; set; }

    /// <summary>A guest's name, until it's forgotten: null for a Player, and for a guest after <see cref="GuestNameMonths"/> months.</summary>
    public string? GuestName { get; set; }

    /// <summary>
    /// A guest's Rating, for the draw while the Social's Club uses the typed one: 1 unless the manager gave one. Null for
    /// a Player, whose Rating in the Social's Club counts.
    /// </summary>
    public int? GuestRating { get; set; }

    /// <summary>
    /// A guest's Level, <see cref="Player.MinLevel"/> to <see cref="Player.MaxLevel"/>, which the manager may give in
    /// place of a Rating while the Social's Club uses the worked-out one (<see cref="Club.UsesWorkedOutRating"/>): the
    /// draw then counts them at its start, and so does the nightly replay. Null for a Player, and a guest given none.
    /// </summary>
    public int? GuestLevel { get; set; }

    public SocialAnswer Answer { get; set; }

    /// <summary>"Happy to play singles": only where the week plays singles, and only with In or Maybe.</summary>
    public bool HappyToPlaySingles { get; set; }

    /// <summary>Its place in the week's order: the list for an In, reply order for a Maybe.</summary>
    public int Position { get; set; }

    /// <summary>When the answer was given, or the manager added them.</summary>
    public DateTimeOffset RepliedAt { get; set; }
}
