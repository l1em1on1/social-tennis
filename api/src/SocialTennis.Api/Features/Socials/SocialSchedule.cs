using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

/// <summary>A Social with its weeks, as one request reads or changes them, and its Club's courts by id.</summary>
internal sealed record SocialSchedule(Social Social, SocialWeeks Weeks, IReadOnlyDictionary<Guid, Court> Courts)
{
    /// <summary>
    /// Opens a transaction holding an advisory lock on this Social, released at commit or rollback. Every change to a
    /// Social or its weeks takes it first: a week's row is made when it's needed, so two changes to one week at once
    /// would both make it, and a change to the Social must see the weeks it keeps as they are.
    /// </summary>
    public static Task<IDbContextTransaction> LockAsync(TennisDbContext db, Guid socialId, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.Social, socialId, cancellationToken);

    /// <summary>
    /// The same, for a manager putting a Player on a week's list: their holder's admission lock first, then the
    /// Social's, the order deleting an account takes them in. An add made while the account is being deleted waits,
    /// then finds the Player in no Club, as a League's add does. A Player's own reply locks through
    /// <see cref="LockForOwnPlayerAsync"/>.
    /// </summary>
    public static async Task<IDbContextTransaction> LockForPlayerAsync(
        TennisDbContext db, Guid socialId, Guid playerId, CancellationToken cancellationToken)
    {
        var email = await db.Players
            .Where(p => p.Id == playerId && p.User != null)
            .Select(p => p.User!.Email)
            .SingleOrDefaultAsync(cancellationToken);
        return await LockForEmailAsync(db, socialId, email, cancellationToken);
    }

    /// <summary>
    /// The same, for a Player of the signed-in User's own: none, and no lock taken, for a Player that User doesn't hold.
    /// The caller still checks the Player under the lock, since the User may have been deleted meanwhile.
    /// </summary>
    public static async Task<IDbContextTransaction?> LockForOwnPlayerAsync(
        TennisDbContext db, Guid socialId, Guid playerId, Guid userId, CancellationToken cancellationToken)
    {
        var email = await db.Players
            .Where(p => p.Id == playerId && p.UserId == userId)
            .Select(p => p.User!.Email)
            .SingleOrDefaultAsync(cancellationToken);
        return email is null ? null : await LockForEmailAsync(db, socialId, email, cancellationToken);
    }

    private static async Task<IDbContextTransaction> LockForEmailAsync(
        TennisDbContext db, Guid socialId, string? email, CancellationToken cancellationToken)
    {
        var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        if (email is not null)
        {
            await ClubAdmission.TakeEmailLockAsync(db, email, cancellationToken);
        }

        await TakeLockAsync(db, socialId, cancellationToken);
        return transaction;
    }

    /// <summary>The same lock, in a transaction already open: for account deletion, which takes several.</summary>
    public static Task TakeLockAsync(TennisDbContext db, Guid socialId, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.Social, socialId, cancellationToken);

    /// <summary>
    /// The Social and its weeks' rows, those <paramref name="held"/> names, tracked to change them; none if it isn't
    /// there. A read that changes nothing takes <see cref="ReadAsync(TennisDbContext, Guid, WeekRows, CancellationToken)"/>.
    /// </summary>
    public static async Task<SocialSchedule?> LoadAsync(TennisDbContext db, Guid socialId, WeekRows held, CancellationToken cancellationToken)
    {
        var social = await db.Socials.Include(s => s.Club).SingleOrDefaultAsync(s => s.Id == socialId, cancellationToken);
        return social is null ? null : await OfAsync(db, social, db.SocialSessions, held, cancellationToken);
    }

    /// <summary>The same, untracked, for a read.</summary>
    public static async Task<SocialSchedule?> ReadAsync(TennisDbContext db, Guid socialId, WeekRows held, CancellationToken cancellationToken) =>
        (await ReadAsync(db, [socialId], held, cancellationToken)).GetValueOrDefault(socialId);

    /// <summary>
    /// The Social, untracked, with the rows of one page of its past weeks, for <see cref="SocialWeeks.Past"/>: the
    /// database is asked for that page's dates, however long the Social has run. None if it isn't there.
    /// </summary>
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
    /// These Socials and their weeks' rows, those <paramref name="held"/> names, by id, as they are in the database
    /// now and untracked, in three commands whatever their number: for a caller that changes nothing on them and may
    /// read again in the same context, as account deletion does for one account after another in the retention job. A
    /// tracked read would give back the entities of the first read, as they were then. A Social that isn't there is
    /// left out.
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

    /// <summary>A Club's courts by id, with their closures, untracked: what its Socials pick from, and show.</summary>
    public static async Task<IReadOnlyDictionary<Guid, Court>> CourtsAsync(TennisDbContext db, Guid clubId, CancellationToken cancellationToken) =>
        await InClubs(db, [clubId]).ToDictionaryAsync(c => c.Id, cancellationToken);

    /// <summary>These Clubs' courts, with their closures, untracked.</summary>
    public static IQueryable<Court> InClubs(TennisDbContext db, IReadOnlyCollection<Guid> clubIds) =>
        db.Courts.AsNoTracking().Include(c => c.Closures).Where(c => clubIds.Contains(c.ClubId));

    /// <summary>
    /// Why these courts can't be picked, for the request's <c>courtIds</c>: one isn't the Club's. A closed one can be
    /// (ADR-0045). None if they can.
    /// </summary>
    public static ValidationProblem? CourtsRefused(IReadOnlyList<Guid> wanted, IReadOnlyDictionary<Guid, Court> courts) =>
        wanted.All(courts.ContainsKey)
            ? null
            : TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["courtIds"] = ["Pick from this club's courts."] });

    /// <summary>The row of a week, made if it has none yet.</summary>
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

    /// <summary>The settings a Social is created with, or changed to: all but its weekday.</summary>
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
        social.KeepScores = settings.KeepScores;
        // Whether it keeps scores or not: one that stops keeps its weight for its scored games, and for when it starts again.
        social.RatingWeight = settings.RatingWeight;
    }

    /// <summary>Before any change: the weeks open now are kept open, whatever the change does to the weeks before them.</summary>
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

    /// <summary>
    /// Why a member can't reply to a week now: none while the week is open. Replies close at the start, and a cancelled
    /// week keeps its list as it was.
    /// </summary>
    public ProblemHttpResult? RepliesClosed(SocialWeek week) => Social.EndedAt is not null ? Ended() : week.Status switch
    {
        SocialSessionStatus.Open => null,
        SocialSessionStatus.Upcoming => NotOpen(),
        SocialSessionStatus.Cancelled => Off(),
        _ => Started(),
    };

    /// <summary>
    /// Why its managers can't change a week's list now: none while it's open, and on the night too, until the week ends,
    /// for a late arrival or someone who can't stay. A week not open yet is opened first,
    /// and a cancelled week keeps its list as it was.
    /// </summary>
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
