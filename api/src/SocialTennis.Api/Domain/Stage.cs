namespace SocialTennis.Api.Domain;

public class Stage
{
    public Guid Id { get; set; }

    public Guid LeagueId { get; set; }

    public League League { get; set; } = null!;

    /// <summary>1 for the first Stage, counting up as Stages roll.</summary>
    public int Number { get; set; }

    /// <summary>In the Club's time zone (ADR-0016).</summary>
    public DateOnly StartDate { get; set; }

    /// <summary>The deadline: the end of it, in the Club's time zone (ADR-0016).</summary>
    public DateOnly EndDate { get; set; }

    public DateTimeOffset OpenedAt { get; set; }

    /// <summary>
    /// Null while it's open. Players' Scores are editable until then, whatever the date: the lock follows this, never
    /// <see cref="EndDate"/> (ADR-0016).
    /// </summary>
    public DateTimeOffset? ClosedAt { get; set; }

    public List<LadderPlace> Places { get; set; } = [];

    public List<Game> Games { get; set; } = [];
}
