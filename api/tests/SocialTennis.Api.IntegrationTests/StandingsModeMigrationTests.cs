using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The migration that gives Leagues a Standings mode (#214), on a database of its own at the migration before it:
/// the shared one is only ever at the latest. Its SQL makes every Divisional League of Teams Standard, so run on the
/// shared database it turned other tests' Bonus points Leagues Standard mid-run (#284).
/// </summary>
public class StandingsModeMigrationTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    private const string Before = "20261125152817_LeagueManagers";

    private const string StandingsModeMigration = "20261126185820_StandingsMode";

    // Leagues as that schema stored them.
    private const int SinglesMixed = 3;
    private const int Foursomes = 7;
    private const int Divisional = 1;
    private const int Knockout = 2;

    [Fact]
    public async Task Old_Divisional_Leagues_of_Teams_become_Standard_and_the_rest_have_no_mode()
    {
        await using var world = await MigrationDatabase.CreateAsync(factory);
        var db = world.Db;
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(Before);
        var clubId = Guid.NewGuid();
        await db.Database.ExecuteSqlAsync($"""INSERT INTO "Clubs" ("Id", "Name") VALUES ({clubId}, {"Old Club"})""");

        async Task<Guid> LeagueAsync(int type, int structure)
        {
            var id = Guid.NewGuid();
            await db.Database.ExecuteSqlAsync(
                $"""
                INSERT INTO "Leagues" (
                    "Id", "ClubId", "Name", "Type", "Structure", "StartDate", "EndDate", "CreatedAt",
                    "ScoreFormat_GamesPerSet", "ScoreFormat_SetsPerGame", "ScoreFormat_MatchTiebreakDecider",
                    "StageLength_Count", "StageLength_Unit")
                VALUES ({id}, {clubId}, {"Old League"}, {type}, {structure}, DATE '2026-07-01', DATE '2026-09-30', now(), 6, 1, false, 1, 2)
                """);
            return id;
        }

        var divisional = await LeagueAsync(SinglesMixed, Divisional);
        var knockout = await LeagueAsync(SinglesMixed, Knockout);
        var foursomes = await LeagueAsync(Foursomes, Divisional);

        await migrator.MigrateAsync(StandingsModeMigration);

        Task<int?> ModeAsync(Guid leagueId) =>
            db.Database.SqlQuery<int?>($"""SELECT "StandingsMode" AS "Value" FROM "Leagues" WHERE "Id" = {leagueId}""").SingleAsync();
        Assert.Equal((int)StandingsMode.Standard, await ModeAsync(divisional));
        Assert.Null(await ModeAsync(knockout));
        Assert.Null(await ModeAsync(foursomes));
    }
}
