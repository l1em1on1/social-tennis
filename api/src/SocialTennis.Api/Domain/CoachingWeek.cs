namespace SocialTennis.Api.Domain;

/// <summary>Has a row only once someone replies, or it's called off (<see cref="CoachingWeeks"/>).</summary>
public class CoachingWeek
{
    /// <summary>How long after its date a week is kept, and what was said to it (ADR-0024).</summary>
    public const int DaysKept = 30;

    public Guid SessionId { get; set; }

    public CoachingSession Session { get; set; } = null!;

    public DateOnly Date { get; set; }

    public DateTimeOffset? CancelledAt { get; set; }

    public List<CoachingReply> Replies { get; set; } = [];
}
