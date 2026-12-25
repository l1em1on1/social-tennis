namespace SocialTennis.Api.Domain;

/// <summary>
/// A member's rating in one Social (CONTEXT.md, Social rating), worked out from that Social's own scored games alone and
/// replaced each night (<c>WorkOutRatingsJob</c>), beside their Club's Rating, which it never moves. Only for someone
/// with a game there that counts. It's their membership's, as the Rating is, and goes with it, or with the Social.
/// </summary>
public class SocialRating
{
    /// <summary>
    /// How many games one is from before the Social's draws go by it (<see cref="Social.DrawsUseSocialRating"/>). The
    /// settings form's hint (<c>social-form.tsx</c>) and the social managers' guide say the number too.
    /// </summary>
    public const int MinGamesToDraw = 10;

    public Guid SocialId { get; set; }

    public Social Social { get; set; } = null!;

    public Guid PlayerId { get; set; }

    /// <summary>The Social's Club, for the membership it goes with.</summary>
    public Guid ClubId { get; set; }

    public ClubMembership Membership { get; set; } = null!;

    public int Rating { get; set; }

    /// <summary>How many of the Social's games it's from: at least one.</summary>
    public int Games { get; set; }
}
