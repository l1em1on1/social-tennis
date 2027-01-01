namespace SocialTennis.Api.Domain;

/// <summary>
/// As it was worded when it was sent. One per User for each thing it's about: news of the same thing replaces it,
/// unread again (<see cref="Notifications.NotificationSubject"/>).
/// </summary>
public class UserNotification
{
    /// <summary>How long one is kept, read or not (ADR-0024).</summary>
    public const int DaysKept = 30;

    /// <summary>How long after it was sent one that no longer holds is still shown, as past.</summary>
    public const int DaysShownPast = 7;

    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    public Guid? GameId { get; set; }

    public Game? Game { get; set; }

    /// <summary>
    /// With <see cref="PlayerId"/>, the invitation it's about; with <see cref="WeekDate"/>, the week.
    /// </summary>
    public Guid? SocialId { get; set; }

    /// <summary>
    /// With <see cref="GameId"/>, the Substitute. With <see cref="ClubId"/>, the one asking to join it.
    /// </summary>
    public Guid? PlayerId { get; set; }

    public SocialInvitation? Invitation { get; set; }

    public DateOnly? WeekDate { get; set; }

    public SocialSession? Week { get; set; }

    /// <summary>
    /// The Players it says have a place on the <see cref="Week"/>, or wait for one again. The notification is taken back
    /// once one of them isn't where it says (<see cref="Features.Socials.DrawnPlaces"/>). Null for any other news.
    /// </summary>
    public List<Guid>? PlacePlayerIds { get; set; }

    /// <summary>Off the <see cref="Week"/>'s list, or declined by the <see cref="Club"/>.</summary>
    public Guid? TakenOffPlayerId { get; set; }

    /// <summary>
    /// How many courts the list filled before, not how many are missing: the most of the gaps told of so far. Null once
    /// there was a draw, whose empty places say.
    /// </summary>
    public int? CourtsToFill { get; set; }

    /// <summary>
    /// It says the <see cref="Week"/> is open for replies, or needs players, so it's for those not on its list too,
    /// until it's played.
    /// </summary>
    public bool Opening { get; set; }

    /// <summary>
    /// With <see cref="PlayerId"/>, the Club that Player asks to join, or was let into. With
    /// <see cref="TakenOffPlayerId"/>, one that declined them.
    /// </summary>
    public Guid? ClubId { get; set; }

    public Club? Club { get; set; }

    public ClubMembership? Membership { get; set; }

    /// <summary>
    /// The League whose Stage opened; with <see cref="PlayerId"/>, the one that Player asked to join, or to withdraw
    /// from.
    /// </summary>
    public Guid? LeagueId { get; set; }

    public League? League { get; set; }

    /// <summary>With <see cref="WeekDate"/>, the coaching week.</summary>
    public Guid? CoachingSessionId { get; set; }

    public CoachingWeek? CoachingWeek { get; set; }

    public required string Title { get; set; }

    public required string[] Lines { get; set; }

    public string? LinkText { get; set; }

    public string? LinkPath { get; set; }

    public DateTimeOffset SentAt { get; set; }

    /// <summary>
    /// A change made it untrue, and nothing else would show that it is. Later news of the same thing clears it.
    /// </summary>
    public bool TakenBack { get; set; }

    /// <summary>Null while it's unread.</summary>
    public DateTimeOffset? ReadAt { get; set; }
}
