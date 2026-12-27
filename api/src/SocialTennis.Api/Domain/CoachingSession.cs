namespace SocialTennis.Api.Domain;

/// <summary>One line of a Club's coaching timetable, held every week. Times are in the Club's time zone (ADR-0016).</summary>
public class CoachingSession
{
    public const int NameMaxLength = 100;

    public const int NoteMaxLength = 500;

    public const int MaxPlaces = 100;

    public Guid Id { get; set; }

    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    public required string Name { get; set; }

    public CoachingAudience Audience { get; set; }

    public Weekday Weekday { get; set; }

    public TimeOnly StartTime { get; set; }

    public TimeOnly EndTime { get; set; }

    /// <summary>Null for no limit.</summary>
    public int? Places { get; set; }

    public string? Note { get; set; }

    /// <summary>For Players from this Level to <see cref="MaxLevel"/>, both included; both or neither.</summary>
    public int? MinLevel { get; set; }

    public int? MaxLevel { get; set; }

    /// <summary>Turned off, it's there to read, and what was said stays, unused, for when it's turned on again.</summary>
    public bool TakesReplies { get; set; } = true;

    /// <summary>Kept a while after, for the news of its weeks called off (<see cref="CoachingWeek.DaysKept"/>).</summary>
    public DateTimeOffset? RemovedAt { get; set; }

    /// <summary>A range keeps out a Player with no Level.</summary>
    public bool IsFor(int? level) => MinLevel is null || (level >= MinLevel && level <= MaxLevel);
}
