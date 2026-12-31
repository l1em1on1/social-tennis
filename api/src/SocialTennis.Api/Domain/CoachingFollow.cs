namespace SocialTennis.Api.Domain;

/// <summary>Whether a Player is waited for in a session's weeks. Kept as <see cref="SocialFollow"/> is.</summary>
public class CoachingFollow
{
    public Guid SessionId { get; set; }

    public CoachingSession Session { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Guid ClubId { get; set; }

    public ClubMembership Membership { get; set; } = null!;

    public bool Following { get; set; }
}
