using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;

namespace SocialTennis.Api.Data;

/// <summary>
/// What a lock is on. Its number keeps its keys apart from every other lock's, so a new lock takes the next one, and
/// none is changed or used again: an API still running the version before may hold it. 1 160 008 was a court's.
/// </summary>
/// <remarks>
/// Several taken together go in this order, so none can deadlock: roles, sign-in links, admission, a League's entry
/// then its results, a Social, default times. Several of one kind go by id, and emails in ordinal order. Deleting a
/// User takes most of them, in this order (<see cref="Accounts.AccountDeletion"/>). A Club's Past results lock comes
/// before all of them: giving away an unclaimed Player takes it, then the email's admission lock.
/// </remarks>
public enum AdvisoryLock
{
    /// <summary>An email address, for which Clubs it lets its User's Players into.</summary>
    Admission = 1_160_001,

    /// <summary>A League's requests, participants and Teams.</summary>
    LeagueEntry = 1_160_002,

    /// <summary>Who is an Admin: one lock for the whole app.</summary>
    AdminRole = 1_160_003,

    /// <summary>An email address, for its sign-in links.</summary>
    SignInLinks = 1_160_004,

    /// <summary>A League's results.</summary>
    LeagueResults = 1_160_005,

    /// <summary>A Player's default times.</summary>
    DefaultTimes = 1_160_006,

    /// <summary>A Social and its weeks.</summary>
    Social = 1_160_007,

    /// <summary>A Club's Past results: its saved upload, its preview and its unclaimed Players.</summary>
    PastResults = 1_160_009,
}

/// <summary>
/// The SQL that takes a Postgres advisory lock. What each protects is said where it's taken. It's released when its
/// transaction commits or rolls back.
/// </summary>
public static class AdvisoryLocks
{
    /// <summary>Opens a transaction holding the lock.</summary>
    public static Task<IDbContextTransaction> BeginAsync(
        TennisDbContext db, AdvisoryLock on, string key, CancellationToken cancellationToken) =>
        BeginAsync(db, () => TakeAsync(db, on, key, cancellationToken), cancellationToken);

    /// <inheritdoc cref="BeginAsync(TennisDbContext, AdvisoryLock, string, CancellationToken)"/>
    public static Task<IDbContextTransaction> BeginAsync(
        TennisDbContext db, AdvisoryLock on, Guid id, CancellationToken cancellationToken) =>
        BeginAsync(db, on, id.ToString(), cancellationToken);

    /// <summary>Opens a transaction holding a lock there is only one of.</summary>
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

    /// <summary>Takes the lock in the transaction already open.</summary>
    public static Task TakeAsync(TennisDbContext db, AdvisoryLock on, string key, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock({(int)on}, hashtext({key}))", cancellationToken);

    /// <inheritdoc cref="TakeAsync(TennisDbContext, AdvisoryLock, string, CancellationToken)"/>
    public static Task TakeAsync(TennisDbContext db, AdvisoryLock on, Guid id, CancellationToken cancellationToken) =>
        TakeAsync(db, on, id.ToString(), cancellationToken);

    /// <summary>Takes a lock there is only one of, in the transaction already open.</summary>
    public static Task TakeAsync(TennisDbContext db, AdvisoryLock on, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock({(int)on}, 0)", cancellationToken);

    /// <summary>
    /// Takes the lock that lets one API at a time migrate the database. It's held until the connection closes, and has
    /// one number, which Postgres keeps apart from the locks above and their two.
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
