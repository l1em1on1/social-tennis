namespace SocialTennis.Api.Domain;

/// <summary>
/// Each ratings calculation replaces this from the Social's own doubles games alone: those scored in the app, and those
/// its Past results hold. It goes with the membership and never moves the Club's Ratings.
/// </summary>
public class SocialRating
{
    /// <summary>
    /// How many games one is from before the Social's draws go by it (<see cref="Social.DrawsUseSocialRating"/>). The
    /// settings form's hint (<c>social-form-fields.tsx</c>) and the social managers' guide say the number too.
    /// </summary>
    public const int MinGamesToDraw = 10;

    public Guid SocialId { get; set; }

    public Social Social { get; set; } = null!;

    public Guid PlayerId { get; set; }

    /// <summary>For the membership it goes with.</summary>
    public Guid ClubId { get; set; }

    public ClubMembership Membership { get; set; } = null!;

    public int Rating { get; set; }

    public int Games { get; set; }
}
