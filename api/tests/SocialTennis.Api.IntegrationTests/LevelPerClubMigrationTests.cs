using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The migration that moves Level from the Player to each of their memberships (#340), on a database of its own at
/// the migration before it: the shared one is only ever at the latest. Found by name, not by its timestamp, so a
/// migration merged before it and its regeneration on a rebase don't break the test.
/// </summary>
public class LevelPerClubMigrationTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    // Memberships as that schema stored them.
    private const int Pending = 0;
    private const int Active = 1;

    [Fact]
    public async Task Each_Players_Level_reaches_every_Club_they_are_in_or_asking_to_join_and_back()
    {
        await using var world = await MigrationDatabase.CreateAsync(factory);
        var db = world.Db;
        var migrator = db.GetService<IMigrator>();
        var migrations = db.Database.GetMigrations().ToList();
        var levelPerClub = migrations.Single(m => m.EndsWith("_LevelPerClub", StringComparison.Ordinal));
        var before = migrations[migrations.IndexOf(levelPerClub) - 1];
        await migrator.MigrateAsync(before);

        async Task<Guid> ClubAsync(string name)
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync($"""INSERT INTO "Clubs" ("Id", "Name") VALUES ({id}, {name})""");
            return id;
        }

        async Task<Guid> PlayerAsync(int? level)
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync(
                $"""INSERT INTO "Players" ("Id", "Name", "CreatedAt", "Level") VALUES ({id}, {"Player " + id}, now(), {level})""");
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
        // Alex, a 3, is in both Clubs; Sam, a 5, is asking to join one; Jo has no Level; Lou, a 2, is in none.
        var alex = await PlayerAsync(3);
        await JoinAsync(alex, riverside, Active, first);
        await JoinAsync(alex, hillside, Active, first.AddDays(1));
        var sam = await PlayerAsync(5);
        await JoinAsync(sam, hillside, Pending, first);
        var jo = await PlayerAsync(null);
        await JoinAsync(jo, riverside, Active, first);
        var lou = await PlayerAsync(2);

        await migrator.MigrateAsync(levelPerClub);

        // In SQL, not through the model: a later migration may give these tables columns this schema hasn't got.
        var levels = await db.Database
            .SqlQuery<MembershipLevel>($"""SELECT "PlayerId", "ClubId", "Level" FROM "ClubMemberships" """)
            .ToDictionaryAsync(m => (m.PlayerId, m.ClubId), m => m.Level);
        Assert.Equal(
            new Dictionary<(Guid, Guid), int?>
            {
                [(alex, riverside)] = 3,
                [(alex, hillside)] = 3,
                [(sam, hillside)] = 5,
                [(jo, riverside)] = null,
            }.OrderBy(l => l.Key),
            levels.OrderBy(l => l.Key));

        // Back: the Clubs give Alex different Levels now, and Alex takes the one from the Club joined first.
        await db.Database.ExecuteSqlAsync(
            $"""UPDATE "ClubMemberships" SET "Level" = 1 WHERE "PlayerId" = {alex} AND "ClubId" = {hillside}""");
        await migrator.MigrateAsync(before);

        var back = await db.Database
            .SqlQuery<PlayerLevel>($"""SELECT "Id", "Level" FROM "Players" """)
            .ToDictionaryAsync(p => p.Id, p => p.Level);
        Assert.Equal(
            new Dictionary<Guid, int?> { [alex] = 3, [sam] = 5, [jo] = null, [lou] = null }.OrderBy(p => p.Key),
            back.OrderBy(p => p.Key));
    }

    private sealed class MembershipLevel
    {
        public Guid PlayerId { get; set; }

        public Guid ClubId { get; set; }

        public int? Level { get; set; }
    }

    private sealed class PlayerLevel
    {
        public Guid Id { get; set; }

        public int? Level { get; set; }
    }
}
