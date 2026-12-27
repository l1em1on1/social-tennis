namespace SocialTennis.Api.Domain;

/// <summary>Shown to the League's Players and kept until the League is deleted.</summary>
public class ScoreChange
{
    public Guid Id { get; set; }

    public Guid LeagueId { get; set; }

    public Guid GameId { get; set; }

    public Game Game { get; set; } = null!;

    public ScoreChangeKind Kind { get; set; }

    public DateTimeOffset At { get; set; }

    /// <summary>Null once that User is deleted.</summary>
    public Guid? ByUserId { get; set; }

    public User? ByUser { get; set; }

    /// <summary>Null for a Manager's record or override.</summary>
    public Guid? ByPlayerId { get; set; }

    public Player? ByPlayer { get; set; }

    /// <summary>Null when the Score was entered.</summary>
    public ScoreValue? Before { get; set; }

    public required ScoreValue After { get; set; }
}
