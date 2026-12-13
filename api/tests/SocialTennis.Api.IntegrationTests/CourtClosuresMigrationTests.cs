using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The <c>CourtClosures</c> migration's data step (ADR-0045), and the columns it replaced dropped a release later, each
/// on a database of its own, taken up and down: the shared test database is only ever at the latest
/// (docs/architecture.md, "Migrations").
/// </summary>
public class CourtClosuresMigrationTests
{
    private const string Before = "20261205175224_InitialCreate";
    private const string CourtClosures = "20261213091843_CourtClosures";

    [Fact]
    public async Task A_disabled_court_becomes_a_closure_from_the_day_it_was_disabled_where_its_Club_is_until_further_notice()
    {
        await using var db = await EmptyDatabaseAsync("tennis_test_court_closures");
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(Before);

        Guid clubId = Guid.NewGuid(), disabled = Guid.NewGuid(), open = Guid.NewGuid();
        // 23:30 UTC on 10 July is 00:30 on the 11th in London, on summer time.
        var disabledAt = new DateTimeOffset(2026, 7, 10, 23, 30, 0, TimeSpan.Zero);
        await db.Database.ExecuteSqlAsync($"""INSERT INTO "Clubs" ("Id", "Name", "TimeZone") VALUES ({clubId}, 'Riverside', 'Europe/London')""");
        await db.Database.ExecuteSqlAsync($"""
            INSERT INTO "Courts" ("Id", "ClubId", "Number", "Surface", "Lights", "DisabledAt")
            VALUES ({disabled}, {clubId}, 6, 0, false, {disabledAt}), ({open}, {clubId}, 1, 0, false, NULL)
            """);

        await migrator.MigrateAsync(CourtClosures);
        var closures = await db.CourtClosures.ToListAsync();
        Assert.Equal([(disabled, new DateOnly(2026, 7, 11), null)], closures.Select(c => (c.CourtId, c.FirstDay, c.LastDay)));
        // The old column stays for the revision before, which reads it until the new one is ready (ADR-0045).
        Assert.Equal([null, disabledAt], await DisabledAtAsync(db));

        // Taken back down, it's disabled from the start of that day where its Club is.
        await migrator.MigrateAsync(Before);
        Assert.Equal([null, new DateTimeOffset(2026, 7, 10, 23, 0, 0, TimeSpan.Zero)], await DisabledAtAsync(db));

        await db.Database.EnsureDeletedAsync();
    }

    [Fact]
    public async Task A_release_later_the_columns_closures_replaced_are_dropped_and_come_back_going_down()
    {
        await using var db = await EmptyDatabaseAsync("tennis_test_court_columns");
        var migrator = db.GetService<IMigrator>();

        await migrator.MigrateAsync();
        Assert.Empty(await ReplacedColumnsAsync(db));

        // Back as InitialCreate made them, nullable.
        await migrator.MigrateAsync(CourtClosures);
        Assert.Equal(["Courts.DisabledAt timestamptz YES", "SocialSessions.PlayedWithout _uuid YES"], await ReplacedColumnsAsync(db));

        await db.Database.EnsureDeletedAsync();
    }

    private static async Task<TennisDbContext> EmptyDatabaseAsync(string name)
    {
        var connection = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__Default")) { Database = name };
        var db = new TennisDbContext(new DbContextOptionsBuilder<TennisDbContext>().UseNpgsql(connection.ConnectionString).Options);
        await db.Database.EnsureDeletedAsync();
        return db;
    }

    /// <summary><c>Courts.DisabledAt</c> and <c>SocialSessions.PlayedWithout</c> where they exist: their type, and whether they're nullable.</summary>
    private static async Task<List<string>> ReplacedColumnsAsync(TennisDbContext db) =>
        await db.Database.SqlQuery<string>($"""
            SELECT table_name || '.' || column_name || ' ' || udt_name || ' ' || is_nullable AS "Value"
            FROM information_schema.columns
            WHERE table_schema = current_schema()
                AND (table_name, column_name) IN (('Courts', 'DisabledAt'), ('SocialSessions', 'PlayedWithout'))
            ORDER BY table_name
            """).ToListAsync();

    /// <summary>Each court's <c>DisabledAt</c>, by number: the column the model no longer maps.</summary>
    private static async Task<List<DateTimeOffset?>> DisabledAtAsync(TennisDbContext db) =>
        await db.Database.SqlQuery<DateTimeOffset?>($"""SELECT "DisabledAt" AS "Value" FROM "Courts" ORDER BY "Number" """).ToListAsync();
}
