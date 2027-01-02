using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;

namespace SocialTennis.Api.Data;

/// <summary>
/// Its number keeps a lock's keys apart from every other's, so a new lock takes the next one, and none is changed or
/// used again: an API still running the version before may hold it. 1 160 008 was a court's.
/// Several taken together go in this order, so none can deadlock: a Club's Past results, roles, sign-in links,
/// admission, a Club's ratings, a League's entry then its results, a Social, a coaching session, default times, a Challenge. Several of one kind go by id,
/// and emails in ordinal order.
/// </summary>
public enum AdvisoryLock
{
    /// <summary>An email address, for which Clubs it lets its User's Players into.</summary>
    Admission = 1_160_001,

    LeagueEntry = 1_160_002,

    /// <summary>One for the whole app.</summary>
    AdminRole = 1_160_003,

    /// <summary>An email address.</summary>
    SignInLinks = 1_160_004,

    LeagueResults = 1_160_005,

    DefaultTimes = 1_160_006,

    Social = 1_160_007,

    PastResults = 1_160_009,

    Coaching = 1_160_010,

    ClubRatings = 1_160_011,

    Challenge = 1_160_012,
}

/// <summary>
/// What each lock protects is said where it's taken. It's released when its transaction commits or rolls back.
/// </summary>
public static class AdvisoryLocks
{
    /// <summary>Opens a transaction holding the lock.</summary>
    public static Task<IDbContextTransaction> BeginAsync(
        TennisDbContext db, AdvisoryLock on, string key, CancellationToken cancellationToken) =>
        BeginAsync(db, () => TakeAsync(db, on, key, cancellationToken), cancellationToken);

    public static Task<IDbContextTransaction> BeginAsync(
        TennisDbContext db, AdvisoryLock on, Guid id, CancellationToken cancellationToken) =>
        BeginAsync(db, on, id.ToString(), cancellationToken);

    public static Task<IDbContextTransaction> BeginAsync(
        TennisDbContext db, AdvisoryLock on, CancellationToken cancellationToken) =>
        BeginAsync(db, () => TakeAsync(db, on, cancellationToken), cancellationToken);

    private static async Task<IDbContextTransaction> BeginAsync(
        TennisDbContext db, Func<Task> take, CancellationToken cancellationToken)
    {
        var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await take();
        return transaction;
    }

    public static Task TakeAsync(TennisDbContext db, AdvisoryLock on, string key, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock({(int)on}, hashtext({key}))", cancellationToken);

    public static Task TakeAsync(TennisDbContext db, AdvisoryLock on, Guid id, CancellationToken cancellationToken) =>
        TakeAsync(db, on, id.ToString(), cancellationToken);

    public static Task TakeAsync(TennisDbContext db, AdvisoryLock on, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock({(int)on}, 0)", cancellationToken);

    /// <summary>
    /// One API at a time migrates the database. Held until the connection closes. One number, which Postgres keeps
    /// apart from the locks above and their two.
    /// </summary>
    public static async Task TakeForMigrationsAsync(NpgsqlConnection connection)
    {
        await using var acquire = new NpgsqlCommand("SELECT pg_advisory_lock(727274201)", connection);
        // Waiting for another host's first-run migrate can exceed the default
        // 30s command timeout — the wait itself must never time out.
        acquire.CommandTimeout = 0;
        await acquire.ExecuteNonQueryAsync();
    }
}
