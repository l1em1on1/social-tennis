namespace SocialTennis.Api.Domain;

/// <summary>
/// A day not picked isn't free (CONTEXT.md, Availability). Its time is the default for its weekday, any time, or a
/// window of its own.
/// </summary>
public class AvailableDay
{
    public Guid StageId { get; set; }

    public Stage Stage { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    public DateOnly Date { get; set; }

    /// <summary>Whatever the default says. False with no window is the default.</summary>
    public bool AnyTime { get; set; }

    public TimeOnly? From { get; set; }

    public TimeOnly? To { get; set; }

    public DayTimes Times => From is not null ? DayTimes.Window : AnyTime ? DayTimes.AnyTime : DayTimes.Default;
}
