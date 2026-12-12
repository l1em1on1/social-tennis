namespace SocialTennis.Api.Domain;

/// <summary>
/// A League given to someone to run (CONTEXT.md, League manager): by a
/// manager of its Club, or one of its own managers, or the League manager
/// who created it. It counts while they hold the League manager role in its Club
/// (a Club manager's covers it): taking the role takes what they run, and giving
/// it back gives it back (as <see cref="SocialManager"/>). Any number per
/// League. Deleted with either. A Club's manager and an Admin need none, and a
/// League with none of its own is run by them.
/// </summary>
public class LeagueManager
{
    public Guid LeagueId { get; set; }

    public League League { get; set; } = null!;

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    public DateTimeOffset AssignedAt { get; set; }
}
