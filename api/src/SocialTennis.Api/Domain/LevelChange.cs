namespace SocialTennis.Api.Domain;

/// <summary>
/// A Club's managers giving a member a Level there, or taking it away, and when: the worked-out Rating applies each
/// at its time (<see cref="RatingReplay"/>, ADR-0044). Written wherever a Level is set, and only when it changes. It's
/// the membership's, as the Level is, and goes with it.
/// </summary>
public class LevelChange
{
    public Guid Id { get; set; }

    public Guid PlayerId { get; set; }

    public Guid ClubId { get; set; }

    public ClubMembership Membership { get; set; } = null!;

    /// <summary>The Level given; none when it was taken away.</summary>
    public int? Level { get; set; }

    /// <summary>
    /// When; none for a Level given before changes were recorded, which counts as given before every game. The migration
    /// that brought this in recorded each Level then that way.
    /// </summary>
    public DateTimeOffset? ChangedAt { get; set; }
}
