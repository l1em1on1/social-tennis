namespace SocialTennis.Api.Domain;

/// <summary>A Player who said they're in for a week. It goes with their membership of the Club.</summary>
public class CoachingPlace
{
    public Guid SessionId { get; set; }

    public DateOnly Date { get; set; }

    public CoachingWeek Week { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Guid ClubId { get; set; }

    public ClubMembership Membership { get; set; } = null!;

    public DateTimeOffset SaidAt { get; set; }
}
