namespace SocialTennis.Api.Domain;

/// <summary>
/// Each week starts from these settings, and may change some for itself (<see cref="SocialSession"/>).
/// <see cref="SocialWeeks"/> works the weeks out on read.
/// </summary>
public class Social
{
    public const int NameMaxLength = 200;

    /// <summary>The limit for a week's own courts too.</summary>
    public const int MaxCourts = 30;

    public const int MinRoundMinutes = 5;

    public const int MaxRoundMinutes = 180;

    /// <summary>
    /// Past today. A week further off isn't one yet, so it can't be opened early, cancelled or changed.
    /// </summary>
    public const int WeeksAhead = 4;

    public const SocialRatingWeight DefaultRatingWeight = SocialRatingWeight.Half;

    public Guid Id { get; set; }

    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    public required string Name { get; set; }

    /// <summary>Fixed when it's created: each week is a date on it.</summary>
    public Weekday Weekday { get; set; }

    /// <summary>In the Club's time zone (ADR-0016), as is <see cref="EndTime"/>, later the same day.</summary>
    public TimeOnly StartTime { get; set; }

    public TimeOnly EndTime { get; set; }

    public int RoundMinutes { get; set; }

    /// <summary>The top court first. Places are cut from a week's list by how many it picks, closed or not.</summary>
    public List<Guid> CourtIds { get; set; } = [];

    public SocialFormat Format { get; set; }

    /// <summary>Set only for up and down the river.</summary>
    public RiverStart? RiverStart { get; set; }

    public SocialSingles Singles { get; set; }

    /// <summary>With <see cref="MaxLevel"/>: both or neither.</summary>
    public int? MinLevel { get; set; }

    public int? MaxLevel { get; set; }

    /// <summary>Null for anyone.</summary>
    public PlayerGender? Gender { get; set; }

    /// <summary>Turned off, the invitations stay, unused, for when it's turned on again.</summary>
    public bool InvitationOnly { get; set; }

    public bool KeepScores { get; set; }

    /// <summary>
    /// For all of them, past ones too. It stays when the Social stops keeping scores, and its scored games still count
    /// by it.
    /// </summary>
    public SocialRatingWeight RatingWeight { get; set; } = DefaultRatingWeight;

    /// <summary>
    /// For whoever has one from enough games (<see cref="SocialRating.MinGamesToDraw"/>), and by the Club's for the
    /// rest. It stays when the Social stops keeping scores, unused until it keeps them again.
    /// </summary>
    public bool DrawsUseSocialRating { get; set; }

    /// <summary>
    /// A Social's ratings start from the Level, so only those who run it see them until it's on (ADR-0024). It stays when
    /// the Social stops keeping scores.
    /// </summary>
    public bool ShowRatingsToMembers { get; set; }

    /// <summary>Open for replies from the start, since there is no week before it.</summary>
    public DateOnly FirstDate { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    /// <summary>
    /// When every member it's for was told of it, followers or not. Never while it's invitation only: an invitation tells
    /// whoever gets one.
    /// </summary>
    public DateTimeOffset? AnnouncedAt { get; set; }

    /// <summary>Only the weeks that had started by then are its sessions.</summary>
    public DateTimeOffset? EndedAt { get; set; }

    /// <summary>
    /// Null if nothing does. An invitation-only Social lets in whoever is invited, whatever its limits. A Player with
    /// no Level is kept out by a range, but one whose gender isn't set isn't kept out by a gender: its managers see
    /// it's unset.
    /// </summary>
    public SocialLimit? KeepsOut(int? level, PlayerGender? gender, bool invited)
    {
        if (InvitationOnly)
        {
            return invited ? null : SocialLimit.NotInvited;
        }

        if (MinLevel is { } lowest && MaxLevel is { } highest)
        {
            if (level is not { } theirs)
            {
                return SocialLimit.NoLevel;
            }

            if (theirs < lowest || theirs > highest)
            {
                return SocialLimit.Levels;
            }
        }

        return Gender is { } only && gender is { } given && given != only ? SocialLimit.Gender : null;
    }
}
