using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The <c>RatingFromResults</c> migration's data step (ADR-0044), on a database of its own, taken to the migration
/// before it and back up, as <see cref="RatingPerClubMigrationTests"/> is: each Level given before it is recorded as
/// given before every game. Found by name, not by its timestamp.
/// </summary>
public class RatingFromResultsMigrationTests
{
    // Memberships as that schema stores them.
    private const int Pending = 0;
    private const int Active = 1;

    [Fact]
    public async Task Each_Level_given_before_it_is_recorded_as_given_before_every_game()
    {
        var connection = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__Default"))
        {
            Database = "tennis_test_rating_from_results",
        };
        await using var db = new TennisDbContext(new DbContextOptionsBuilder<TennisDbContext>().UseNpgsql(connection.ConnectionString).Options);
        await db.Database.EnsureDeletedAsync();
        var migrator = db.GetService<IMigrator>();
        var migrations = db.Database.GetMigrations().ToList();
        var ratingFromResults = migrations.Single(m => m.EndsWith("_RatingFromResults", StringComparison.Ordinal));
        var before = migrations[migrations.IndexOf(ratingFromResults) - 1];
        await migrator.MigrateAsync(before);

        var club = Guid.NewGuid();
        await db.Database.ExecuteSqlAsync($"""INSERT INTO "Clubs" ("Id", "Name", "TimeZone") VALUES ({club}, 'Riverside', 'Europe/London')""");

        async Task<Guid> MemberAsync(int status, int? level)
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync($"""INSERT INTO "Players" ("Id", "Name", "CreatedAt") VALUES ({id}, {"Player " + id}, now())""");
            await db.Database.ExecuteSqlAsync(
                $"""
                INSERT INTO "ClubMemberships" ("PlayerId", "ClubId", "Status", "RequestedAt", "Level")
                VALUES ({id}, {club}, {status}, now(), {level})
                """);
            return id;
        }

        // Alex is at Level 3; Sam, asking to join, at 2; Jo has none.
        var alex = await MemberAsync(Active, 3);
        var sam = await MemberAsync(Pending, 2);
        await MemberAsync(Active, null);

        await migrator.MigrateAsync(ratingFromResults);

        // In SQL, not through the model: a later migration may change this table.
        var changes = await db.Database
            .SqlQuery<Change>($"""SELECT "PlayerId", "Level", "ChangedAt" FROM "LevelChanges" """)
            .ToListAsync();
        Assert.Equal(
            [(alex, 3), (sam, 2)],
            changes.OrderBy(c => c.Level is 3 ? 0 : 1).Select(c => (c.PlayerId, c.Level ?? 0)));
        Assert.All(changes, change => Assert.Null(change.ChangedAt));

        // Back: the record goes, and the Levels stay.
        await migrator.MigrateAsync(before);
        Assert.Equal(
            [3, 2],
            await db.Database
                .SqlQuery<int>($"""SELECT "Level" AS "Value" FROM "ClubMemberships" WHERE "Level" IS NOT NULL ORDER BY "Level" DESC""")
                .ToListAsync());

        await db.Database.EnsureDeletedAsync();
    }

    private sealed class Change
    {
        public Guid PlayerId { get; set; }

        public int? Level { get; set; }

        public DateTimeOffset? ChangedAt { get; set; }
    }
}
