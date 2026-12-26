using System.Text.Json.Serialization;

namespace SocialTennis.Api.Domain;

/// <summary>
/// Holds only while the same Players are level at that place (<see cref="Group"/>): a Score that changes the tie leaves
/// it aside, and the ladder asks again. The Manager can still order the tie at the close.
/// </summary>
public class TieMark
{
    public Guid StageId { get; set; }

    public Stage Stage { get; set; } = null!;

    public Guid LeagueId { get; set; }

    public int Division { get; set; }

    public TieMarkPlace Place { get; set; }

    /// <summary>The ids of the Teams level there when it was marked, not of their Players, in id order.</summary>
    public Guid[] Group { get; set; } = [];

    public Guid TeamId { get; set; }

    /// <summary>
    /// Cleared only if the Player row itself goes: deleting their account keeps it, as "Former player".
    /// </summary>
    public Guid? MarkedById { get; set; }

    public Player? MarkedBy { get; set; }

    public DateTimeOffset MarkedAt { get; set; }
}

/// <summary>Up from first, or down from last.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<TieMarkPlace>))]
public enum TieMarkPlace
{
    Up = 1,
    Down = 2,
}
