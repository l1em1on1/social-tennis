namespace SocialTennis.Api.Domain;

/// <summary>
/// A Notification kept for a User to read in the app (CONTEXT.md, Notification; ADR-0040), as it was worded when it was
/// sent. One per User for each thing it's about: news of the same thing replaces it, unread again. Deleted with the
/// User, or with the Game, invitation, week, membership, League or Club, and <see cref="DaysKept"/> days after it was sent (<see cref="Jobs.PurgeInactiveAccountsJob"/>).
/// </summary>
public class UserNotification
{
    /// <summary>How long one is kept, read or not (ADR-0024).</summary>
    public const int DaysKept = 30;

    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    /// <summary>The Game it's about: its Date or Score, or a Substitute in it; none for news of a Social (<see cref="Notifications.NotificationSubject"/>).</summary>
    public Guid? GameId { get; set; }

    public Game? Game { get; set; }

    /// <summary>With <see cref="PlayerId"/>, the invitation it's about; with <see cref="WeekDate"/>, the week. None for a Game or a Club.</summary>
    public Guid? SocialId { get; set; }

    /// <summary>With <see cref="GameId"/>, the Player who stands in, or was to and isn't needed any more. With <see cref="ClubId"/>, the one asking to join it.</summary>
    public Guid? PlayerId { get; set; }

    public SocialInvitation? Invitation { get; set; }

    public DateOnly? WeekDate { get; set; }

    public SocialSession? Week { get; set; }

    /// <summary>
    /// The Players it says have a place on the <see cref="Week"/>, or wait for one again; none for any other news. It's
    /// taken back by these once one of them isn't where it says (<see cref="Features.Socials.DrawnPlaces"/>).
    /// </summary>
    public List<Guid>? PlacePlayerIds { get; set; }

    /// <summary>The Player it says was taken off the <see cref="Week"/>'s list, or declined by the <see cref="Club"/>; none for any other news.</summary>
    public Guid? TakenOffPlayerId { get; set; }

    /// <summary>
    /// For those who run a Social, told its <see cref="Week"/> is short: how many courts its list filled before, the
    /// most of the gaps told of so far. None
    /// once there was a draw, whose empty places say, and none for any other news.
    /// </summary>
    public int? CourtsToFill { get; set; }

    /// <summary>It says the <see cref="Week"/> is open for replies, or needs players, so it's for those not on its list too, until it's played.</summary>
    public bool Opening { get; set; }

    /// <summary>With <see cref="PlayerId"/>, the Club that Player asks to join, or was let into. With <see cref="TakenOffPlayerId"/>, one that declined them.</summary>
    public Guid? ClubId { get; set; }

    public Club? Club { get; set; }

    public ClubMembership? Membership { get; set; }

    /// <summary>The League whose Stage opened; with <see cref="PlayerId"/>, the one that Player asked to join, or to withdraw from.</summary>
    public Guid? LeagueId { get; set; }

    public League? League { get; set; }

    public required string Title { get; set; }

    public required string[] Lines { get; set; }

    /// <summary>What the link into the web app says; none without a link.</summary>
    public string? LinkText { get; set; }

    public string? LinkPath { get; set; }

    public DateTimeOffset SentAt { get; set; }

    /// <summary>When the User saw it; null while it's unread.</summary>
    public DateTimeOffset? ReadAt { get; set; }
}
