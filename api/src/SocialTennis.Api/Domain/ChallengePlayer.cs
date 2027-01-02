namespace SocialTennis.Api.Domain;

public class ChallengePlayer
{
    public Guid ChallengeId { get; set; }

    public Challenge Challenge { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    /// <summary>1 is the side of whoever made it, 2 the other.</summary>
    public int Side { get; set; }

    /// <summary>Null until they say yes.</summary>
    public DateTimeOffset? AcceptedAt { get; set; }
}
