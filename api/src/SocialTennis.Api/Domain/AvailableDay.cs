namespace SocialTennis.Api.Domain;

/// <summary>
/// A day a Player picked as free in a Stage (#9, #276; CONTEXT.md,
/// Availability). A day not picked isn't free. Its time is the Player's
/// default for its weekday (<see cref="DefaultTime"/>), any time
/// (<see cref="AnyTime"/>), or a window of its own (<see cref="From"/> to
/// <see cref="To"/>). The days every Player in a Game is free, with the time
/// they share, are suggested for its Date. It's the Player's alone: deleting
/// their account deletes it (<c>AccountDeletion</c>).
/// </summary>
public class AvailableDay
{
    public Guid StageId { get; set; }

    public Stage Stage { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    public DateOnly Date { get; set; }

    /// <summary>Any time, whatever the default says. False with no window: the default.</summary>
    public bool AnyTime { get; set; }

    /// <summary>From when, with <see cref="To"/>: the day's own window. None: the default, or any time.</summary>
    public TimeOnly? From { get; set; }

    /// <summary>Until when, after <see cref="From"/>.</summary>
    public TimeOnly? To { get; set; }

    /// <summary>Which of the three it is.</summary>
    public DayTimes Times => From is not null ? DayTimes.Window : AnyTime ? DayTimes.AnyTime : DayTimes.Default;
}
