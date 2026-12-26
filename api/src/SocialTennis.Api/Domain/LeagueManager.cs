namespace SocialTennis.Api.Domain;

/// <summary>
/// Counts only while they hold a role that runs Leagues in its Club (<see cref="Access.LeagueRunners"/>). A Club's
/// manager and an Admin need none.
/// </summary>
public class LeagueManager
{
    public Guid LeagueId { get; set; }

    public League League { get; set; } = null!;

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    public DateTimeOffset AssignedAt { get; set; }
}
