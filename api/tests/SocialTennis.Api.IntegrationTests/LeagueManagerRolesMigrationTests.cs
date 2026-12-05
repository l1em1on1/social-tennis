using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The migration that gives the League manager role to everyone given a League without it (#341): a League counts only
/// with the role from then on, so nobody who ran one loses it on deploy. On a database of its own at the migration
/// before it: the shared one is only ever at the latest.
/// </summary>
public class LeagueManagerRolesMigrationTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    private const string Before = "20261203084922_SocialDraws";

    // Roles and Leagues as that schema stored them.
    private const int Manager = 1;
    private const int LeagueManager = 2;
    private const int SocialManager = 3;
    private const int SinglesMixed = 3;
    private const int Divisional = 1;

    [Fact]
    public async Task Everyone_given_a_League_holds_the_role_after_and_nobody_gets_a_second_one()
    {
        await using var world = await MigrationDatabase.CreateAsync(factory);
        var db = world.Db;
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(Before);

        async Task<Guid> ClubAsync()
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync($"""INSERT INTO "Clubs" ("Id", "Name") VALUES ({id}, {"Club " + id})""");
            return id;
        }

        async Task<Guid> LeagueAsync(Guid clubId)
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync(
                $"""
                INSERT INTO "Leagues" (
                    "Id", "ClubId", "Name", "Type", "Structure", "StartDate", "EndDate", "CreatedAt",
                    "ScoreFormat_GamesPerSet", "ScoreFormat_SetsPerGame", "ScoreFormat_MatchTiebreakDecider",
                    "StageLength_Count", "StageLength_Unit")
                VALUES ({id}, {clubId}, {"Old League"}, {SinglesMixed}, {Divisional}, DATE '2026-07-01', DATE '2026-09-30', now(), 6, 1, false, 1, 2)
                """);
            return id;
        }

        async Task<Guid> UserAsync()
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync(
                $"""INSERT INTO "Users" ("Id", "Email", "CreatedAt", "Roles") VALUES ({id}, {id + "@example.test"}, now(), 0)""");
            return id;
        }

        Task RoleAsync(Guid clubId, Guid userId, int kind) =>
            db.Database.ExecuteSqlAsync(
                $"""INSERT INTO "ClubRoles" ("ClubId", "UserId", "Kind", "GrantedAt") VALUES ({clubId}, {userId}, {kind}, now())""");

        Task GiveAsync(Guid leagueId, Guid userId) =>
            db.Database.ExecuteSqlAsync(
                $"""INSERT INTO "LeagueManagers" ("LeagueId", "UserId", "AssignedAt") VALUES ({leagueId}, {userId}, now())""");

        var club = await ClubAsync();
        var other = await ClubAsync();
        var (first, second, elsewhere) = (await LeagueAsync(club), await LeagueAsync(club), await LeagueAsync(other));

        // Given a League, no role: whether or not they're in the Club still, the rows don't say, and both get it.
        var given = await UserAsync();
        await GiveAsync(first, given);
        // Given two Leagues of one Club: one role.
        var twice = await UserAsync();
        await GiveAsync(first, twice);
        await GiveAsync(second, twice);
        // Holding it already: nothing new.
        var holder = await UserAsync();
        await RoleAsync(club, holder, LeagueManager);
        await GiveAsync(first, holder);
        // A Club manager's role covers it: still that one role.
        var manager = await UserAsync();
        await RoleAsync(club, manager, Manager);
        await GiveAsync(second, manager);
        // A Social manager only: the League manager role beside it.
        var social = await UserAsync();
        await RoleAsync(club, social, SocialManager);
        await GiveAsync(first, social);
        // The role in another Club is that Club's: given a League here, they get it here.
        var otherClubs = await UserAsync();
        await RoleAsync(other, otherClubs, LeagueManager);
        await GiveAsync(second, otherClubs);
        // A Club manager elsewhere, given a League of that Club: nothing new there, nor here.
        var otherManager = await UserAsync();
        await RoleAsync(other, otherManager, Manager);
        await GiveAsync(elsewhere, otherManager);
        // Not given anything: nothing.
        var nobody = await UserAsync();

        await migrator.MigrateAsync();

        var roles = (await db.ClubRoles.Select(r => new { r.ClubId, r.UserId, r.Kind }).ToListAsync())
            .Select(r => (r.ClubId, r.UserId, r.Kind))
            .ToHashSet();
        Assert.Equal(
            new HashSet<(Guid, Guid, ClubRoleKind)>
            {
                (club, given, ClubRoleKind.LeagueManager),
                (club, twice, ClubRoleKind.LeagueManager),
                (club, holder, ClubRoleKind.LeagueManager),
                (club, manager, ClubRoleKind.Manager),
                (club, social, ClubRoleKind.SocialManager),
                (club, social, ClubRoleKind.LeagueManager),
                (other, otherClubs, ClubRoleKind.LeagueManager),
                (club, otherClubs, ClubRoleKind.LeagueManager),
                (other, otherManager, ClubRoleKind.Manager),
            },
            roles);
        Assert.DoesNotContain(roles, r => r.UserId == nobody);

        // Down keeps them: a role it gave can't be told from one given before or since.
        await migrator.MigrateAsync(Before);
        Assert.Equal(roles.Count, await db.Database.SqlQuery<int>($"""SELECT count(*)::int AS "Value" FROM "ClubRoles" """).SingleAsync());
    }
}
