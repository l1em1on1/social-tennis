namespace SocialTennis.Api.Domain;

/// <summary>
/// A Club's weekly series of informal sessions (CONTEXT.md, Social), run by a Social manager. It
/// runs week after week from <see cref="FirstDate"/> until its manager ends it. Each week is a session: it starts
/// from these settings, and may change some for itself (<see cref="SocialSession"/>). A week needs no row until it
/// has something of its own: <see cref="SocialWeeks"/> works the weeks out on read.
/// </summary>
public class Social
{
    public const int NameMaxLength = 200;

    /// <summary>The most courts a Social, or a week, picks.</summary>
    public const int MaxCourts = 30;

    public const int MinRoundMinutes = 5;

    public const int MaxRoundMinutes = 180;

    /// <summary>
    /// How far ahead its weeks run, in weeks past today: a week further off isn't one yet, so it can't be opened early,
    /// cancelled or changed until it comes into range. On its own weekday, today's week
    /// and four more are listed.
    /// </summary>
    public const int WeeksAhead = 4;

    /// <summary>A new Social's <see cref="RatingWeight"/>.</summary>
    public const SocialRatingWeight DefaultRatingWeight = SocialRatingWeight.Half;

    public Guid Id { get; set; }

    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    public required string Name { get; set; }

    /// <summary>The day it's played on. Fixed when it's created: each week is a date on it.</summary>
    public Weekday Weekday { get; set; }

    /// <summary>A time of day in the Club's time zone (ADR-0016), as is <see cref="EndTime"/>, later the same day.</summary>
    public TimeOnly StartTime { get; set; }

    public TimeOnly EndTime { get; set; }

    /// <summary>How long a round of its draw lasts: the session's length divided by it is its rounds.</summary>
    public int RoundMinutes { get; set; }

    /// <summary>
    /// Its usual courts, picked from the Club's (<see cref="Court"/>), the top court first
    /// (<see cref="CourtPicks"/>). A week can change them for itself. Places are cut from the top of a week's list by
    /// how many it picks, closed or not.
    /// </summary>
    public List<Guid> CourtIds { get; set; } = [];

    public SocialFormat Format { get; set; }

    /// <summary>Set for up and down the river, and only for it.</summary>
    public RiverStart? RiverStart { get; set; }

    public SocialSingles Singles { get; set; }

    /// <summary>The lowest Level it's for, with <see cref="MaxLevel"/>: both or neither.</summary>
    public int? MinLevel { get; set; }

    public int? MaxLevel { get; set; }

    /// <summary>The gender it's for; none for anyone.</summary>
    public PlayerGender? Gender { get; set; }

    /// <summary>
    /// Whether only the Players its managers invite see it and reply to its weeks (<see cref="SocialInvitation"/>), whatever
    /// its limits. Off unless its managers turn it on. Turned off, the invitations stay, unused, for when it's turned on again.
    /// </summary>
    public bool InvitationOnly { get; set; }

    /// <summary>Whether its games take scores. Off unless its manager turns it on.</summary>
    public bool KeepScores { get; set; }

    /// <summary>
    /// How much its games count toward Rating, for all of them, past ones too. Its managers see it only while
    /// it keeps scores. It stays when the Social stops keeping them, and its scored games still count by it.
    /// </summary>
    public SocialRatingWeight RatingWeight { get; set; } = DefaultRatingWeight;

    /// <summary>
    /// Whether its draws go by its own rating (<see cref="SocialRating"/>) for whoever has one from enough games
    /// (<see cref="SocialRating.MinGamesToDraw"/>), and by the Club's for the rest. Off unless its managers turn it on. It
    /// stays when the Social stops keeping scores, unused until it keeps them again.
    /// </summary>
    public bool DrawsUseSocialRating { get; set; }

    /// <summary>
    /// Its first week: the first date on its weekday, in the Club's time zone, that hadn't started when it was
    /// created. That week is open for replies from the start, since there is no week before it.
    /// </summary>
    public DateOnly FirstDate { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    /// <summary>When its manager ended it. Only the weeks that had started by then are its sessions.</summary>
    public DateTimeOffset? EndedAt { get; set; }

    /// <summary>
    /// What keeps a Player with this Level and gender from replying In or Maybe themselves: none if nothing does. An
    /// invitation-only Social keeps out whoever isn't invited, and lets in whoever is, whatever its limits. Otherwise its
    /// limits: with a Level range, a Player with no Level is kept out; with a gender, a Player whose gender isn't set
    /// isn't, and its managers see it's unset. A manager adding someone skips them.
    /// </summary>
    /// <param name="invited">The Player is on its invitations: counted only while it's invitation only.</param>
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
