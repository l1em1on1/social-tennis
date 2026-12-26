namespace SocialTennis.Api.Domain;

/// <summary>
/// Worked out from that Social's own scored games alone, and replaced each night. It never moves the Club's Rating. It
/// goes with the membership.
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
