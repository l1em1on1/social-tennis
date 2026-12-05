namespace SocialTennis.Api.Domain;

/// <summary>
/// One week of a <see cref="Social"/> that has something of its own (#15, ADR-0038): a setting its manager changed
/// for that week (its courts among them), a note, a cancellation, or its opening. A week with nothing of its own has no row, and follows the
/// Social (<see cref="SocialWeeks"/>).
/// </summary>
/// <remarks>
/// Each setting is null while the week follows the Social's, so a change to the Social reaches it; the times, and
/// the format with its river start, go in pairs. A week that has started keeps what it had: before the Social
/// changes, every week that has started is given all of its settings (<see cref="SocialWeeks.Freeze"/>).
/// </remarks>
public class SocialSession
{
    public const int NoteMaxLength = 500;

    public Guid SocialId { get; set; }

    public Social Social { get; set; } = null!;

    /// <summary>The week's date, on the Social's weekday, in the Club's time zone (ADR-0016).</summary>
    public DateOnly Date { get; set; }

    /// <summary>Its own start, with <see cref="EndTime"/>; both or neither.</summary>
    public TimeOnly? StartTime { get; set; }

    public TimeOnly? EndTime { get; set; }

    /// <summary>Its own courts, picked from the Club's, the top court first (#352), where they differ from the Social's.</summary>
    public List<Guid>? CourtIds { get; set; }

    /// <summary>
    /// Courts it picks that it was played without (#352): closed before it started, and opened again since. Opening a
    /// court changes nothing about a week under way or played, so it still plays without them; its picks stay as they
    /// were, so it isn't made a week of its own (<see cref="SocialWeeks.KeepCourts"/>).
    /// </summary>
    public List<Guid>? PlayedWithout { get; set; }

    /// <summary>Its own format, with <see cref="RiverStart"/> when it's up and down the river.</summary>
    public SocialFormat? Format { get; set; }

    public RiverStart? RiverStart { get; set; }

    public SocialSingles? Singles { get; set; }

    /// <summary>
    /// The round it had, kept once it has started and the Social changes, as is <see cref="KeepScores"/>. Neither is a
    /// week's to change: a week still to start follows the Social's.
    /// </summary>
    public int? RoundMinutes { get; set; }

    public bool? KeepScores { get; set; }

    /// <summary>The manager's note for that week alone.</summary>
    public string? Note { get; set; }

    /// <summary>When its manager cancelled it: it counts as ended from then.</summary>
    public DateTimeOffset? CancelledAt { get; set; }

    /// <summary>
    /// Set when a manager opens it early, or when a change to the weeks before it would close it again: once open
    /// for replies, a week stays open until it starts.
    /// </summary>
    public DateTimeOffset? OpenedAt { get; set; }
}
