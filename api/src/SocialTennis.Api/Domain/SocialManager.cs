namespace SocialTennis.Api.Domain;

/// <summary>
/// A Social given to someone to run (#15, ADR-0038): the Social manager who created it, or one a Club manager or its
/// own managers (#341) gave it to. It counts while they hold the Social manager role in its Club: taking the role
/// takes what they run, and giving it back gives it back. Any number per Social. Deleted with either. A Club's
/// manager and an Admin need none: they run every Social in it.
/// </summary>
public class SocialManager
{
    public Guid SocialId { get; set; }

    public Social Social { get; set; } = null!;

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    public DateTimeOffset AssignedAt { get; set; }
}
