namespace SocialTennis.Api.Domain;

/// <summary>
/// Never deleted: a correction or an override changes it in place, so who played it and its history stay with the Game.
/// </summary>
public class Score
{
    public Guid GameId { get; set; }

    /// <summary>With <see cref="GameId"/>, keeps the Score in its Game's League.</summary>
    public Guid LeagueId { get; set; }

    public Game Game { get; set; } = null!;

    /// <summary>In the Club's time zone (ADR-0016).</summary>
    public DateOnly PlayedOn { get; set; }

    /// <summary>In the order played. Stored as one JSON column.</summary>
    public List<ScoreSet> Sets { get; set; } = [];

    /// <summary>Stored, so Standings needn't recompute it. As declared, for a Retirement.</summary>
    public int Winner { get; set; }

    /// <summary>See CONTEXT.md, Retirement: a played result, with a declared winner.</summary>
    public bool Retired { get; set; }

    /// <summary>Null when a Manager recorded it.</summary>
    public Guid? SubmittedById { get; set; }

    public Player? SubmittedBy { get; set; }

    /// <summary>Null once that User is deleted.</summary>
    public Guid? SubmittedByUserId { get; set; }

    public DateTimeOffset SubmittedAt { get; set; }

    public ScoreConfirmation? Confirmation { get; set; }

    /// <summary>
    /// Postgres's xmin (ADR-0018): an edit sends the version it was based on, and a stale one is refused.
    /// </summary>
    public uint Version { get; set; }
}
