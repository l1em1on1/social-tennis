using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The <c>SocialRatingWeight</c> migration (ADR-0044), on a database of its own, taken to the migration before it and
/// back up: the shared test database is only ever at the latest (docs/architecture.md, "Migrations"). Found by name,
/// not by its timestamp, so a migration merged before it, and its regeneration on a rebase, don't break the test.
/// </summary>
public class SocialRatingWeightMigrationTests
{
    [Fact]
    public async Task Every_Social_counts_half_toward_Rating_those_from_before_and_those_the_revision_before_still_creates()
    {
        var connection = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__Default"))
        {
            Database = "tennis_test_social_rating_weight",
        };
        await using var db = new TennisDbContext(new DbContextOptionsBuilder<TennisDbContext>().UseNpgsql(connection.ConnectionString).Options);
        await db.Database.EnsureDeletedAsync();
        var migrator = db.GetService<IMigrator>();
        var migrations = db.Database.GetMigrations().ToList();
        var ratingWeight = migrations.Single(m => m.EndsWith("_SocialRatingWeight", StringComparison.Ordinal));
        var before = migrations[migrations.IndexOf(ratingWeight) - 1];
        await migrator.MigrateAsync(before);

        var clubId = Guid.NewGuid();
        await db.Database.ExecuteSqlAsync($"""INSERT INTO "Clubs" ("Id", "Name", "TimeZone") VALUES ({clubId}, 'Riverside', 'Europe/London')""");
        // Inserted as the revision before does, which knows no weight: once before the migration, and once after it.
        async Task<Guid> SocialAsync(bool keepScores)
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync($"""
                INSERT INTO "Socials" ("Id", "ClubId", "Name", "Weekday", "StartTime", "EndTime", "RoundMinutes", "CourtIds",
                    "Format", "Singles", "KeepScores", "FirstDate", "CreatedAt")
                VALUES ({id}, {clubId}, 'Club Night', 4, '19:00', '21:00', 30, ARRAY[]::uuid[], 1, 1, {keepScores}, '2026-12-17', now())
                """);
            return id;
        }

        var scored = await SocialAsync(keepScores: true);
        var unscored = await SocialAsync(keepScores: false);
        await migrator.MigrateAsync(ratingWeight);
        var later = await SocialAsync(keepScores: true);

        // In SQL, not through the model: a later migration may change this table.
        var weights = await db.Database
            .SqlQuery<SocialWeight>($"""SELECT "Id", "RatingWeight" FROM "Socials" """)
            .ToDictionaryAsync(s => s.Id, s => s.RatingWeight);
        var half = (int)SocialRatingWeight.Half;
        Assert.Equal(
            new Dictionary<Guid, int> { [scored] = half, [unscored] = half, [later] = half }.OrderBy(s => s.Key),
            weights.OrderBy(s => s.Key));

        await db.Database.EnsureDeletedAsync();
    }

    private sealed class SocialWeight
    {
        public Guid Id { get; set; }

        public int RatingWeight { get; set; }
    }
}
