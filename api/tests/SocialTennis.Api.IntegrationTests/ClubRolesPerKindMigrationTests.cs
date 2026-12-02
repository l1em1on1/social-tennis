using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The migration that lets someone hold more than one role in a Club (#15): a League manager can be a Social manager
/// too. On a database of its own at the migration before it: the shared one is only ever at the latest.
/// </summary>
public class ClubRolesPerKindMigrationTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    private const string Before = "20261201232944_PartnerSwap";

    private const int Manager = 1;
    private const int LeagueManager = 2;
    private const int SocialManager = 3;

    [Fact]
    public async Task The_roles_held_stay_and_on_the_way_back_a_Social_manager_goes()
    {
        await using var world = await MigrationDatabase.CreateAsync(factory);
        var db = world.Db;
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(Before);
        var clubId = Guid.NewGuid();
        await db.Database.ExecuteSqlAsync($"""INSERT INTO "Clubs" ("Id", "Name") VALUES ({clubId}, {"Club " + clubId})""");

        async Task<Guid> UserAsync(int? kind)
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync(
                $"""INSERT INTO "Users" ("Id", "Email", "CreatedAt", "Roles") VALUES ({id}, {id + "@example.test"}, now(), 0)""");
            if (kind is { } held)
            {
                await db.Database.ExecuteSqlAsync(
                    $"""INSERT INTO "ClubRoles" ("ClubId", "UserId", "Kind", "GrantedAt") VALUES ({clubId}, {id}, {held}, now())""");
            }

            return id;
        }

        var manager = await UserAsync(Manager);
        var leagueManager = await UserAsync(LeagueManager);

        await migrator.MigrateAsync();

        Assert.Equal(
            new[] { (manager, ClubRoleKind.Manager), (leagueManager, ClubRoleKind.LeagueManager) }.Order(),
            (await db.ClubRoles.Select(r => new { r.UserId, r.Kind }).ToListAsync()).Select(r => (r.UserId, r.Kind)).Order());

        // Now the League manager can be a Social manager as well, and someone else only that.
        var socialManager = Guid.NewGuid();
        await db.Database.ExecuteSqlAsync(
            $"""INSERT INTO "Users" ("Id", "Email", "CreatedAt", "Roles") VALUES ({socialManager}, {socialManager + "@example.test"}, now(), 0)""");
        foreach (var userId in new[] { leagueManager, socialManager })
        {
            await db.Database.ExecuteSqlAsync(
                $"""INSERT INTO "ClubRoles" ("ClubId", "UserId", "Kind", "GrantedAt") VALUES ({clubId}, {userId}, {SocialManager}, now())""");
        }

        await migrator.MigrateAsync(Before);

        // Back: one role a Club and User again, and no kind the code before knew nothing of.
        var back = await db.Database
            .SqlQuery<string>($"""SELECT "UserId"::text || ':' || "Kind"::text AS "Value" FROM "ClubRoles" """)
            .ToListAsync();
        Assert.Equal(new[] { $"{manager}:{Manager}", $"{leagueManager}:{LeagueManager}" }.Order(), back.Order());
    }
}
