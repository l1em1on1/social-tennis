namespace SocialTennis.Api.Domain;

/// <summary>
/// A week with nothing of its own has no row, and follows the Social (<see cref="SocialWeeks"/>). Each setting is null
/// while the week follows the Social's; the times, and the format with its river start, go in pairs. Before the Social
/// changes, every week that has started is given all of its settings (<see cref="SocialWeeks.Freeze"/>).
/// </summary>
public class SocialSession
{
    public const int NoteMaxLength = 500;

    /// <summary>How long after a call for players before its managers can call again: enough that a second tap can't.</summary>
    public const int HoursBetweenCalls = 3;

    public Guid SocialId { get; set; }

    public Social Social { get; set; } = null!;

    /// <summary>In the Club's time zone (ADR-0016).</summary>
    public DateOnly Date { get; set; }

    public TimeOnly? StartTime { get; set; }

    public TimeOnly? EndTime { get; set; }

    /// <summary>Null when the same as the Social's. The top court first.</summary>
    public List<Guid>? CourtIds { get; set; }

    public SocialFormat? Format { get; set; }

    public RiverStart? RiverStart { get; set; }

    public SocialSingles? Singles { get; set; }

    /// <summary>
    /// Kept once the week has started and the Social changes, as is <see cref="KeepScores"/>. Neither is a week's to
    /// change.
    /// </summary>
    public int? RoundMinutes { get; set; }

    public bool? KeepScores { get; set; }

    public string? Note { get; set; }

    /// <summary>It counts as ended from then.</summary>
    public DateTimeOffset? CancelledAt { get; set; }

    /// <summary>
    /// Set when a manager opens it early, or when a change to the weeks before it would close it again: once open for
    /// replies, a week stays open until it starts.
    /// </summary>
    public DateTimeOffset? OpenedAt { get; set; }

    /// <summary>
    /// Null until members are told, so they're told once (<see cref="Features.Socials.WeekOpening"/>).
    /// </summary>
    public DateTimeOffset? OpeningToldAt { get; set; }

    public DateTimeOffset? CalledAt { get; set; }
}
