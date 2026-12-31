using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

internal sealed record SocialSchedule(Social Social, SocialWeeks Weeks, IReadOnlyDictionary<Guid, Court> Courts)
{
    /// <summary>
    /// Tracked, to change them. A read takes
    /// <see cref="ReadAsync(TennisDbContext, Guid, WeekRows, CancellationToken)"/>.
    /// </summary>
    public static async Task<SocialSchedule?> LoadAsync(TennisDbContext db, Guid socialId, WeekRows held, CancellationToken cancellationToken)
    {
        var social = await db.Socials.Include(s => s.Club).SingleOrDefaultAsync(s => s.Id == socialId, cancellationToken);
        return social is null ? null : await OfAsync(db, social, db.SocialSessions, held, cancellationToken);
    }

    public static async Task<SocialSchedule?> ReadAsync(TennisDbContext db, Guid socialId, WeekRows held, CancellationToken cancellationToken) =>
        (await ReadAsync(db, [socialId], held, cancellationToken)).GetValueOrDefault(socialId);

    /// <summary>The database is asked for that page's dates alone, however long the Social has run.</summary>
    public static async Task<SocialSchedule?> ReadPastAsync(
        TennisDbContext db, Guid socialId, DateTimeOffset now, int offset, int limit, CancellationToken cancellationToken)
    {
        var social = await db.Socials.AsNoTracking().Include(s => s.Club).SingleOrDefaultAsync(s => s.Id == socialId, cancellationToken);
        if (social is null)
        {
            return null;
        }

        var held = WeekRows.Around(now, SocialWeeks.PastDates(social, social.Club.TimeZone, now, offset, limit));
        return await OfAsync(db, social, db.SocialSessions.AsNoTracking(), held, cancellationToken);
    }

    private static async Task<SocialSchedule> OfAsync(
        TennisDbContext db, Social social, IQueryable<SocialSession> sessions, WeekRows held, CancellationToken cancellationToken)
    {
        var rows = await held.Of(sessions.Where(r => r.SocialId == social.Id)).ToListAsync(cancellationToken);
        var courts = await CourtsAsync(db, social.ClubId, cancellationToken);
        return new SocialSchedule(social, new SocialWeeks(social, rows, social.Club.TimeZone, courts, held), courts);
    }

    /// <summary>
    /// Three commands, whatever their number. Untracked, since the retention job reads again in one context: a tracked
    /// read would give back the entities of the first, as they were then.
    /// </summary>
    public static async Task<IReadOnlyDictionary<Guid, SocialSchedule>> ReadAsync(
        TennisDbContext db,
        IReadOnlyCollection<Guid> socialIds,
        WeekRows held,
        CancellationToken cancellationToken)
    {
        var socials = await db.Socials.AsNoTracking().Include(s => s.Club).Where(s => socialIds.Contains(s.Id)).ToListAsync(cancellationToken);
        var rows = (await held.Of(db.SocialSessions.AsNoTracking().Where(r => socialIds.Contains(r.SocialId))).ToListAsync(cancellationToken))
            .ToLookup(r => r.SocialId);
        var clubIds = socials.Select(s => s.ClubId).Distinct().ToList();
        var courtsOf = (await InClubs(db, clubIds).ToListAsync(cancellationToken))
            .GroupBy(c => c.ClubId)
            .ToDictionary(club => club.Key, IReadOnlyDictionary<Guid, Court> (club) => club.ToDictionary(c => c.Id));
        return socials.ToDictionary(
            s => s.Id,
            s =>
            {
                var courts = courtsOf.GetValueOrDefault(s.ClubId) ?? new Dictionary<Guid, Court>();
                return new SocialSchedule(s, new SocialWeeks(s, rows[s.Id], s.Club.TimeZone, courts, held), courts);
            });
    }

    public static async Task<IReadOnlyDictionary<Guid, Court>> CourtsAsync(TennisDbContext db, Guid clubId, CancellationToken cancellationToken) =>
        await InClubs(db, [clubId]).ToDictionaryAsync(c => c.Id, cancellationToken);

    public static IQueryable<Court> InClubs(TennisDbContext db, IReadOnlyCollection<Guid> clubIds) =>
        db.Courts.AsNoTracking().Include(c => c.Closures).Where(c => clubIds.Contains(c.ClubId));

    /// <summary>A closed one can be picked.</summary>
    public static ValidationProblem? CourtsRefused(IReadOnlyList<Guid> wanted, IReadOnlyDictionary<Guid, Court> courts) =>
        wanted.All(courts.ContainsKey)
            ? null
            : TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["courtIds"] = ["Pick from this club's courts."] });

    public static async Task<SocialSession> RowAsync(TennisDbContext db, Guid socialId, DateOnly date, CancellationToken cancellationToken)
    {
        var row = await db.SocialSessions.FindAsync([socialId, date], cancellationToken);
        if (row is null)
        {
            row = new SocialSession { SocialId = socialId, Date = date };
            db.SocialSessions.Add(row);
        }

        return row;
    }

    public static void Apply(Social social, ISocialSettings settings)
    {
        social.Name = settings.Name.Trim();
        social.StartTime = settings.StartTime;
        social.EndTime = settings.EndTime;
        social.RoundMinutes = settings.RoundMinutes;
        social.CourtIds = [.. settings.CourtIds];
        social.Format = settings.Format;
        social.RiverStart = settings.Format == SocialFormat.UpAndDownTheRiver ? settings.RiverStart : null;
        social.Singles = settings.Singles;
        social.MinLevel = settings.MinLevel;
        social.MaxLevel = settings.MaxLevel;
        social.Gender = settings.Gender;
        social.InvitationOnly = settings.InvitationOnly;
        social.KeepScores = settings.KeepScores;
        // Whether it keeps scores or not: one that stops keeps its weight for its scored games, and for when it starts again.
        social.RatingWeight = settings.RatingWeight;
        social.DrawsUseSocialRating = settings.DrawsUseSocialRating;
        social.ShowRatingsToMembers = settings.ShowRatingsToMembers;
    }

    /// <summary>Call it before any change, which could close the weeks open now.</summary>
    public void KeepOpen(TennisDbContext db, DateTimeOffset now) => db.SocialSessions.AddRange(Weeks.KeepOpen(now));

    public static ProblemHttpResult Ended() =>
        Refusals.Conflict(
            RefusalCode.SocialEnded,
            title: "This social has ended, so it can't change now.");

    public static ProblemHttpResult Started() =>
        Refusals.Conflict(
            RefusalCode.SessionStarted,
            title: "This week's social has started, so it can't change now.");

    public static ProblemHttpResult Cancelled() =>
        Refusals.Conflict(
            RefusalCode.SessionCancelled,
            title: "This week is cancelled. Bring it back first, then open it.");

    /// <summary>Replies close at the start.</summary>
    public ProblemHttpResult? RepliesClosed(SocialWeek week) => Social.EndedAt is not null ? Ended() : week.Status switch
    {
        SocialSessionStatus.Open => null,
        SocialSessionStatus.Upcoming => NotOpen(),
        SocialSessionStatus.Cancelled => Off(),
        _ => Started(),
    };

    /// <summary>On the night too, until the week ends, for a late arrival or someone who can't stay.</summary>
    public ProblemHttpResult? ListClosed(SocialWeek week) => Social.EndedAt is not null ? Ended() : week.Status switch
    {
        SocialSessionStatus.Open or SocialSessionStatus.Started => null,
        SocialSessionStatus.Upcoming => NotOpen(),
        SocialSessionStatus.Cancelled => Off(),
        _ => Refusals.Conflict(
            RefusalCode.SessionEnded,
            title: "This week's been played, so its list stays as it was."),
    };

    private static ProblemHttpResult NotOpen() =>
        Refusals.Conflict(
            RefusalCode.SessionNotOpen,
            title: "This week isn't open for replies yet.");

    private static ProblemHttpResult Off() =>
        Refusals.Conflict(
            RefusalCode.SessionOff,
            title: "This week's social is off, so its list can't change.");
}
