namespace SocialTennis.Api.Domain;

/// <summary>What a Player said to a week: an In takes a place, a Maybe doesn't. It goes with their membership of the Club.</summary>
public class CoachingReply
{
    public Guid SessionId { get; set; }

    public DateOnly Date { get; set; }

    public CoachingWeek Week { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Guid ClubId { get; set; }

    public ClubMembership Membership { get; set; } = null!;

    public SocialAnswer Answer { get; set; }

    public DateTimeOffset RepliedAt { get; set; }
}
