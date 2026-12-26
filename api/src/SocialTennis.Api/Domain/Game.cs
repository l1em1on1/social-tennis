namespace SocialTennis.Api.Domain;

public class Game
{
    public Guid Id { get; set; }

    public Guid LeagueId { get; set; }

    public Guid StageId { get; set; }

    public Stage Stage { get; set; } = null!;

    public int Division { get; set; }

    public List<GameSide> Sides { get; set; } = [];

    public Score? Score { get; set; }

    /// <summary>See CONTEXT.md, Void. Undone only while its Stage is open.</summary>
    public DateTimeOffset? VoidedAt { get; set; }

    public Guid? VoidedByUserId { get; set; }

    public DateOnly? Date { get; set; }

    /// <summary>Null for a Game arranged before start times came in.</summary>
    public TimeOnly? StartTime { get; set; }

    /// <summary>Free text, for the Players' own reference.</summary>
    public string? Court { get; set; }

    /// <summary>
    /// Cleared only if the Player row itself goes: deleting their account keeps it, as "Former player".
    /// </summary>
    public Guid? DateSetById { get; set; }

    public Player? DateSetBy { get; set; }

    public const int CourtMaxLength = 50;
}
