using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The <c>RatingSwitch</c> migration (ADR-0044), on a database of its own, taken to the migration before it, up and back:
/// the shared test database is only ever at the latest (docs/architecture.md, "Migrations"). Found by name, not by its
/// timestamp, so a migration merged before it, and its regeneration on a rebase, don't break the test.
/// </summary>
public class RatingSwitchMigrationTests
{
    // A reply as that schema stores it.
    private const int In = 1;

    [Fact]
    public async Task The_typed_Ratings_stay_for_the_revision_before_and_this_one_leaves_them_out()
    {
        var connection = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__Default"))
        {
            Database = "tennis_test_rating_switch",
        };
        await using var db = new TennisDbContext(new DbContextOptionsBuilder<TennisDbContext>().UseNpgsql(connection.ConnectionString).Options);
        await db.Database.EnsureDeletedAsync();
        var migrator = db.GetService<IMigrator>();
        var migrations = db.Database.GetMigrations().ToList();
        var ratingSwitch = migrations.Single(m => m.EndsWith("_RatingSwitch", StringComparison.Ordinal));
        var before = migrations[migrations.IndexOf(ratingSwitch) - 1];
        await migrator.MigrateAsync(before);

        var clubId = Guid.NewGuid();
        var socialId = Guid.NewGuid();
        await db.Database.ExecuteSqlAsync($"""INSERT INTO "Clubs" ("Id", "Name", "TimeZone") VALUES ({clubId}, 'Riverside', 'Europe/London')""");
        await db.Database.ExecuteSqlAsync($"""
            INSERT INTO "Socials" ("Id", "ClubId", "Name", "Weekday", "StartTime", "EndTime", "RoundMinutes", "CourtIds",
                "Format", "Singles", "KeepScores", "FirstDate", "CreatedAt")
            VALUES ({socialId}, {clubId}, 'Club Night', 4, '19:00', '21:00', 30, ARRAY[]::uuid[], 1, 1, true, '2026-12-17', now())
            """);
        await db.Database.ExecuteSqlAsync($"""INSERT INTO "SocialSessions" ("SocialId", "Date") VALUES ({socialId}, '2026-12-17')""");

        // As the revision before writes them, with a Rating, and as this one does, without.
        async Task<Guid> MemberAsync(int? rating)
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync($"""INSERT INTO "Players" ("Id", "Name", "CreatedAt") VALUES ({id}, {"Player " + id}, now())""");
            await (rating is { } typed
                ? db.Database.ExecuteSqlAsync($"""
                    INSERT INTO "ClubMemberships" ("PlayerId", "ClubId", "Status", "RequestedAt", "Rating")
                    VALUES ({id}, {clubId}, 1, now(), {typed})
                    """)
                : db.Database.ExecuteSqlAsync($"""
                    INSERT INTO "ClubMemberships" ("PlayerId", "ClubId", "Status", "RequestedAt") VALUES ({id}, {clubId}, 1, now())
                    """));
            return id;
        }

        var position = 0;
        Task<int> ReplyAsync(Guid? playerId, string? name, int? rating, int? level) =>
            level is null
                ? db.Database.ExecuteSqlAsync($"""
                    INSERT INTO "SocialReplies" ("Id", "SocialId", "Date", "PlayerId", "GuestName", "GuestRating", "Answer",
                        "HappyToPlaySingles", "Position", "RepliedAt")
                    VALUES ({Guid.NewGuid()}, {socialId}, '2026-12-17', {playerId}, {name}, {rating}, {In}, false, {++position}, now())
                    """)
                : db.Database.ExecuteSqlAsync($"""
                    INSERT INTO "SocialReplies" ("Id", "SocialId", "Date", "PlayerId", "GuestName", "GuestLevel", "Answer",
                        "HappyToPlaySingles", "Position", "RepliedAt")
                    VALUES ({Guid.NewGuid()}, {socialId}, '2026-12-17', {playerId}, {name}, {level}, {In}, false, {++position}, now())
                    """);

        var typedBefore = await MemberAsync(5);
        await ReplyAsync(null, "Gail Before", 3, null);
        await migrator.MigrateAsync(ratingSwitch);

        // The revision before, still serving: a member and a guest with a Rating.
        var typedDuring = await MemberAsync(4);
        await ReplyAsync(null, "Gail During", 2, null);
        await ReplyAsync(typedDuring, null, null, null);
        // This revision: a member without, given the column's 1, and guests with a Level or none.
        var untyped = await MemberAsync(null);
        await ReplyAsync(null, "Gail After", null, 3);
        await ReplyAsync(null, "Hal After", null, null);
        // A member's reply takes no guest's Level.
        var refused = await Assert.ThrowsAsync<PostgresException>(() => ReplyAsync(untyped, null, null, 3));
        Assert.Equal(PostgresErrorCodes.CheckViolation, refused.SqlState);

        // In SQL, not through the model, which no longer maps these columns.
        var ratings = await db.Database
            .SqlQuery<Membership>($"""SELECT "PlayerId", "Rating" FROM "ClubMemberships" """)
            .ToDictionaryAsync(m => m.PlayerId, m => m.Rating);
        Assert.Equal(
            new Dictionary<Guid, int> { [typedBefore] = 5, [typedDuring] = 4, [untyped] = 1 }.OrderBy(m => m.Key),
            ratings.OrderBy(m => m.Key));
        List<(string, int?)> guests = [("Gail Before", 3), ("Gail During", 2), ("Gail After", null), ("Hal After", null)];
        Assert.Equal(guests, await GuestsAsync(db));
        List<int?> levels = [null, null, 3, null];
        Assert.Equal(
            levels,
            await db.Database
                .SqlQuery<int?>($"""SELECT "GuestLevel" AS "Value" FROM "SocialReplies" WHERE "PlayerId" IS NULL ORDER BY "Position" """)
                .ToListAsync());
        Assert.False(await db.Database
            .SqlQuery<bool>($"""SELECT "UsesWorkedOutRating" AS "Value" FROM "Clubs" WHERE "Id" = {clubId}""")
            .SingleAsync());

        // Back: a guest added without a Rating is given the revision before's 1.
        await migrator.MigrateAsync(before);
        List<(string, int?)> back = [("Gail Before", 3), ("Gail During", 2), ("Gail After", 1), ("Hal After", 1)];
        Assert.Equal(back, await GuestsAsync(db));

        await db.Database.EnsureDeletedAsync();
    }

    /// <summary>Each guest in the order added, and the Rating they were given.</summary>
    private static async Task<List<(string, int?)>> GuestsAsync(TennisDbContext db) =>
        [
            .. (await db.Database
                .SqlQuery<Guest>($"""SELECT "GuestName", "GuestRating" FROM "SocialReplies" WHERE "PlayerId" IS NULL ORDER BY "Position" """)
                .ToListAsync())
            .Select(g => (g.GuestName, g.GuestRating)),
        ];

    private sealed class Membership
    {
        public Guid PlayerId { get; set; }

        public int Rating { get; set; }
    }

    private sealed class Guest
    {
        public string GuestName { get; set; } = "";

        public int? GuestRating { get; set; }
    }
}
