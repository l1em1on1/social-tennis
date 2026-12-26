namespace SocialTennis.Api.Domain;

public class League
{
    public const int NameMaxLength = 200;

    public const int DefaultDivisionSize = 4;

    public const int MinDivisionSize = 2;

    public const int MaxDivisionSize = 8;

    /// <summary>Never a Bye.</summary>
    public const int FoursomesDivisionSize = 4;

    public Guid Id { get; set; }

    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    public required string Name { get; set; }

    public LeagueType Type { get; set; }

    public LeagueStructure Structure { get; set; }

    /// <summary>In the Club's time zone (ADR-0016).</summary>
    public DateOnly StartDate { get; set; }

    /// <summary>In the Club's time zone: the League runs to the end of it (ADR-0016).</summary>
    public DateOnly EndDate { get; set; }

    public required StageLength StageLength { get; set; }

    /// <summary>Set only for a Divisional League: a Knockout round has no Relegation to run.</summary>
    public StageRoll? StageRoll { get; set; }

    public required ScoreFormat ScoreFormat { get; set; }

    /// <summary>
    /// The size the Start screen proposes: the Manager may make any a Team bigger or smaller. Null for Knockout, which
    /// has no Divisions, and Foursomes, whose Divisions are always 4.
    /// </summary>
    public int? DivisionSize { get; set; }

    /// <summary>Null for Knockout, which has none, and Foursomes, which always ranks by games won.</summary>
    public StandingsMode? StandingsMode { get; set; }

    /// <summary>Turning it off stops new or changed Substitutes: those already named still play.</summary>
    public bool SubstitutesAllowed { get; set; } = true;

    /// <summary>
    /// The other side is asked to confirm each Score a Player enters (<see cref="ScoreConfirmation"/>).
    /// </summary>
    public bool ConfirmScores { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public List<LeagueParticipant> Participants { get; set; } = [];

    public List<LeagueJoinRequest> JoinRequests { get; set; } = [];

    public List<Team> Teams { get; set; } = [];

    /// <summary>None until the League starts.</summary>
    public List<Stage> Stages { get; set; } = [];
}
