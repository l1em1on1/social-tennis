namespace SocialTennis.Api.Domain;

/// <summary>
/// A Notification kept for a User to read in the app (CONTEXT.md, Notification; ADR-0040), as it was worded when it was
/// sent. One per User for each thing it's about: news of the same thing replaces it, unread again. Deleted with the
/// User or the Club, and <see cref="DaysKept"/> days after it was sent (<see cref="Jobs.PurgeInactiveAccountsJob"/>).
/// </summary>
public class UserNotification
{
    /// <summary>How long one is kept, read or not (ADR-0024).</summary>
    public const int DaysKept = 30;

    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    /// <summary>The Club it happened in: the User sees it only while they hold a Player there.</summary>
    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    /// <summary>What it's about, such as one Game's date: <see cref="Notifications.NotificationMessage.About"/>.</summary>
    public required string About { get; set; }

    public required string Title { get; set; }

    public required string[] Lines { get; set; }

    /// <summary>What the link into the web app says; none without a link.</summary>
    public string? LinkText { get; set; }

    public string? LinkPath { get; set; }

    public DateTimeOffset SentAt { get; set; }

    /// <summary>When the User saw it; null while it's unread.</summary>
    public DateTimeOffset? ReadAt { get; set; }
}
