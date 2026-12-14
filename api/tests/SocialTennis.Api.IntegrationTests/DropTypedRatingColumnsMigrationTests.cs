using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The <c>DropTypedRatingColumns</c> migration (ADR-0044), on a database of its own, taken to the migration before it, up
/// and back: the shared test database is only ever at the latest (docs/architecture.md, "Migrations"). Found by name, not
/// by its timestamp, so a migration merged before it, and its regeneration on a rebase, don't break the test.
/// </summary>
public class DropTypedRatingColumnsMigrationTests
{
    // A reply and a membership as that schema stores them.
    private const int In = 1;
    private const int Active = 1;

    private static readonly List<string> TypedRatings = ["ClubMemberships.Rating", "Players.Rating", "SocialReplies.GuestRating"];

    [Fact]
    public async Task The_typed_Ratings_go_and_come_back_at_their_defaults()
    {
        var connection = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__Default"))
        {
            Database = "tennis_test_drop_typed_ratings",
        };
        await using var db = new TennisDbContext(new DbContextOptionsBuilder<TennisDbContext>().UseNpgsql(connection.ConnectionString).Options);
        await db.Database.EnsureDeletedAsync();
        var migrator = db.GetService<IMigrator>();
        var migrations = db.Database.GetMigrations().ToList();
        var drop = migrations.Single(m => m.EndsWith("_DropTypedRatingColumns", StringComparison.Ordinal));
        var before = migrations[migrations.IndexOf(drop) - 1];
        await migrator.MigrateAsync(before);

        // A member and a guest, each with a typed Rating, as the revisions before wrote them.
        var clubId = Guid.NewGuid();
        var socialId = Guid.NewGuid();
        var playerId = Guid.NewGuid();
        await db.Database.ExecuteSqlAsync($"""INSERT INTO "Clubs" ("Id", "Name", "TimeZone") VALUES ({clubId}, 'Riverside', 'Europe/London')""");
        await db.Database.ExecuteSqlAsync(
            $"""INSERT INTO "Players" ("Id", "Name", "Rating", "CreatedAt") VALUES ({playerId}, 'Alex', 40, now())""");
        await db.Database.ExecuteSqlAsync($"""
            INSERT INTO "ClubMemberships" ("PlayerId", "ClubId", "Status", "RequestedAt", "Rating")
            VALUES ({playerId}, {clubId}, {Active}, now(), 5)
            """);
        await db.Database.ExecuteSqlAsync($"""
            INSERT INTO "Socials" ("Id", "ClubId", "Name", "Weekday", "StartTime", "EndTime", "RoundMinutes", "CourtIds",
                "Format", "Singles", "KeepScores", "FirstDate", "CreatedAt")
            VALUES ({socialId}, {clubId}, 'Club Night', 4, '19:00', '21:00', 30, ARRAY[]::uuid[], 1, 1, true, '2026-12-17', now())
            """);
        await db.Database.ExecuteSqlAsync($"""INSERT INTO "SocialSessions" ("SocialId", "Date") VALUES ({socialId}, '2026-12-17')""");
        await db.Database.ExecuteSqlAsync($"""
            INSERT INTO "SocialReplies" ("Id", "SocialId", "Date", "PlayerId", "GuestName", "GuestRating", "GuestLevel", "Answer",
                "HappyToPlaySingles", "Position", "RepliedAt")
            VALUES ({Guid.NewGuid()}, {socialId}, '2026-12-17', NULL, 'Gail', 3, 2, {In}, false, 1, now())
            """);
        Assert.Equal(TypedRatings, await TypedRatingsAsync(db));

        await migrator.MigrateAsync(drop);
        Assert.Empty(await TypedRatingsAsync(db));
        // The guest check still keeps a guest's Level off a member's reply.
        var refused = await Assert.ThrowsAsync<PostgresException>(() => db.Database.ExecuteSqlAsync($"""
            INSERT INTO "SocialReplies" ("Id", "SocialId", "Date", "PlayerId", "GuestLevel", "Answer", "HappyToPlaySingles",
                "Position", "RepliedAt")
            VALUES ({Guid.NewGuid()}, {socialId}, '2026-12-17', {playerId}, 3, {In}, false, 2, now())
            """));
        Assert.Equal(PostgresErrorCodes.CheckViolation, refused.SqlState);

        // Back: the columns, each at its default, since the numbers they held are gone.
        await migrator.MigrateAsync(before);
        Assert.Equal(TypedRatings, await TypedRatingsAsync(db));
        Assert.Equal(1, await db.Database.SqlQuery<int>($"""SELECT "Rating" AS "Value" FROM "Players" """).SingleAsync());
        Assert.Equal(1, await db.Database.SqlQuery<int>($"""SELECT "Rating" AS "Value" FROM "ClubMemberships" """).SingleAsync());
        Assert.Null(await db.Database.SqlQuery<int?>($"""SELECT "GuestRating" AS "Value" FROM "SocialReplies" """).SingleAsync());

        await db.Database.EnsureDeletedAsync();
    }

    /// <summary>Which of the typed Rating's columns the database has, as <c>Table.Column</c>.</summary>
    private static async Task<List<string>> TypedRatingsAsync(TennisDbContext db) =>
        [
            .. (await db.Database
                .SqlQuery<string>($"""
                    SELECT table_name || '.' || column_name AS "Value"
                    FROM information_schema.columns
                    WHERE table_schema = current_schema()
                        AND (table_name, column_name) IN (('Players', 'Rating'), ('ClubMemberships', 'Rating'), ('SocialReplies', 'GuestRating'))
                    """)
                .ToListAsync())
            .Order(StringComparer.Ordinal),
        ];
}
