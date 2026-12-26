namespace SocialTennis.Api.Domain;

/// <summary>
/// Counts only while they hold the Social manager role in its Club (<see cref="Access.SocialRunners"/>). A Club's
/// manager and an Admin need none.
/// </summary>
public class SocialManager
{
    public Guid SocialId { get; set; }

    public Social Social { get; set; } = null!;

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    public DateTimeOffset AssignedAt { get; set; }
}
