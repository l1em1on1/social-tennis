namespace SocialTennis.Api.Domain;

/// <summary>
/// The worked-out Rating applies each at its time (<see cref="RatingReplay"/>), so it's written wherever a Level is
/// set, and only when it changes.
/// </summary>
public class LevelChange
{
    public Guid Id { get; set; }

    public Guid PlayerId { get; set; }

    public Guid ClubId { get; set; }

    public ClubMembership Membership { get; set; } = null!;

    /// <summary>Null when it was taken away.</summary>
    public int? Level { get; set; }

    /// <summary>
    /// Null for a Level given before changes were recorded, which counts as given before every game.
    /// </summary>
    public DateTimeOffset? ChangedAt { get; set; }
}
