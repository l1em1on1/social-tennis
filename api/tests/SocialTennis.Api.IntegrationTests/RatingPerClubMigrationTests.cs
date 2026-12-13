using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The <c>RatingPerClub</c> migration's data step (ADR-0044), on a database of its own, taken to the migration before it
/// and back up: the shared test database is only ever at the latest (docs/architecture.md, "Migrations"). Found by name,
/// not by its timestamp, so a migration merged before it, and its regeneration on a rebase, don't break the test.
/// </summary>
public class RatingPerClubMigrationTests
{
    // Memberships as that schema stores them.
    private const int Pending = 0;
    private const int Active = 1;

    [Fact]
    public async Task Each_Players_Rating_reaches_every_Club_they_are_in_or_asking_to_join_and_back()
    {
        var connection = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__Default"))
        {
            Database = "tennis_test_rating_per_club",
        };
        await using var db = new TennisDbContext(new DbContextOptionsBuilder<TennisDbContext>().UseNpgsql(connection.ConnectionString).Options);
        await db.Database.EnsureDeletedAsync();
        var migrator = db.GetService<IMigrator>();
        var migrations = db.Database.GetMigrations().ToList();
        var ratingPerClub = migrations.Single(m => m.EndsWith("_RatingPerClub", StringComparison.Ordinal));
        var before = migrations[migrations.IndexOf(ratingPerClub) - 1];
        await migrator.MigrateAsync(before);

        async Task<Guid> ClubAsync(string name)
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync($"""INSERT INTO "Clubs" ("Id", "Name", "TimeZone") VALUES ({id}, {name}, 'Europe/London')""");
            return id;
        }

        async Task<Guid> PlayerAsync(int rating)
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync(
                $"""INSERT INTO "Players" ("Id", "Name", "Rating", "CreatedAt") VALUES ({id}, {"Player " + id}, {rating}, now())""");
            return id;
        }

        async Task JoinAsync(Guid playerId, Guid clubId, int status, DateTimeOffset requestedAt) =>
            await db.Database.ExecuteSqlAsync(
                $"""
                INSERT INTO "ClubMemberships" ("PlayerId", "ClubId", "Status", "RequestedAt")
                VALUES ({playerId}, {clubId}, {status}, {requestedAt})
                """);

        var riverside = await ClubAsync("Riverside");
        var hillside = await ClubAsync("Hillside");
        var first = new DateTimeOffset(2026, 10, 1, 9, 0, 0, TimeSpan.Zero);
        // Alex, a 40, is in both Clubs; Sam, a 7, is asking to join one; Jo is at 1; Lou, a 25, is in none.
        var alex = await PlayerAsync(40);
        await JoinAsync(alex, riverside, Active, first);
        await JoinAsync(alex, hillside, Active, first.AddDays(1));
        var sam = await PlayerAsync(7);
        await JoinAsync(sam, hillside, Pending, first);
        var jo = await PlayerAsync(1);
        await JoinAsync(jo, riverside, Active, first);
        var lou = await PlayerAsync(25);

        await migrator.MigrateAsync(ratingPerClub);

        // Today's numbers, on every membership. In SQL, not through the model: a later migration may change these tables.
        Assert.Equal(
            new Dictionary<(Guid, Guid), int>
            {
                [(alex, riverside)] = 40,
                [(alex, hillside)] = 40,
                [(sam, hillside)] = 7,
                [(jo, riverside)] = 1,
            }.OrderBy(r => r.Key),
            (await MembershipRatingsAsync(db)).OrderBy(r => r.Key));
        // The old column stays for the revision before, which reads it until the new one is ready (docs/architecture.md,
        // "Release flow").
        Assert.Equal(25, (await PlayerRatingsAsync(db))[lou]);

        // Back: the Clubs rate Alex differently now, and Alex takes the Rating from the Club joined first. Lou, in no
        // Club, keeps theirs.
        await db.Database.ExecuteSqlAsync(
            $"""UPDATE "ClubMemberships" SET "Rating" = 12 WHERE "PlayerId" = {alex} AND "ClubId" = {riverside}""");
        await db.Database.ExecuteSqlAsync(
            $"""UPDATE "ClubMemberships" SET "Rating" = 3 WHERE "PlayerId" = {alex} AND "ClubId" = {hillside}""");
        await migrator.MigrateAsync(before);

        Assert.Equal(
            new Dictionary<Guid, int> { [alex] = 12, [sam] = 7, [jo] = 1, [lou] = 25 }.OrderBy(p => p.Key),
            (await PlayerRatingsAsync(db)).OrderBy(p => p.Key));

        await db.Database.EnsureDeletedAsync();
    }

    private static async Task<Dictionary<(Guid, Guid), int>> MembershipRatingsAsync(TennisDbContext db) =>
        await db.Database
            .SqlQuery<MembershipRating>($"""SELECT "PlayerId", "ClubId", "Rating" FROM "ClubMemberships" """)
            .ToDictionaryAsync(m => (m.PlayerId, m.ClubId), m => m.Rating);

    /// <summary>Each Player's <c>Rating</c>: the column the model no longer maps.</summary>
    private static async Task<Dictionary<Guid, int>> PlayerRatingsAsync(TennisDbContext db) =>
        await db.Database
            .SqlQuery<PlayerRating>($"""SELECT "Id", "Rating" FROM "Players" """)
            .ToDictionaryAsync(p => p.Id, p => p.Rating);

    private sealed class MembershipRating
    {
        public Guid PlayerId { get; set; }

        public Guid ClubId { get; set; }

        public int Rating { get; set; }
    }

    private sealed class PlayerRating
    {
        public Guid Id { get; set; }

        public int Rating { get; set; }
    }
}
