using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The migration that names a Social's courts (#120), on a database of its own at the migration before it: the Socials
/// there are, and their weeks, come through with no names, so every court is "Court 1", "Court 2"… as before.
/// </summary>
public class SocialCourtNamesMigrationTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    private const string Before = "20261203084922_SocialDraws";

    private const string CourtNamesMigration = "20261204000251_SocialCourtNames";

    [Fact]
    public async Task Socials_made_before_have_no_court_names_and_their_weeks_follow_them()
    {
        await using var world = await MigrationDatabase.CreateAsync(factory);
        var db = world.Db;
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(Before);
        var (clubId, socialId) = (Guid.NewGuid(), Guid.NewGuid());
        await db.Database.ExecuteSqlAsync($"""INSERT INTO "Clubs" ("Id", "Name") VALUES ({clubId}, {"Old Club"})""");
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO "Socials" (
                "Id", "ClubId", "Name", "Weekday", "StartTime", "EndTime", "RoundMinutes", "Courts", "Format", "Singles",
                "KeepScores", "FirstDate", "CreatedAt")
            VALUES ({socialId}, {clubId}, {"Old Social"}, 4, TIME '19:00', TIME '21:00', 30, 3, 1, 1, false, DATE '2026-12-03', now())
            """);
        await db.Database.ExecuteSqlAsync(
            $"""INSERT INTO "SocialSessions" ("SocialId", "Date", "Courts") VALUES ({socialId}, DATE '2026-12-10', 2)""");

        await migrator.MigrateAsync(CourtNamesMigration);

        Assert.Equal(
            0,
            await db.Database.SqlQuery<int>(
                $"""SELECT cardinality("CourtNames") AS "Value" FROM "Socials" WHERE "Id" = {socialId}""").SingleAsync());
        Assert.True(
            await db.Database.SqlQuery<bool>(
                $"""SELECT "CourtNames" IS NULL AS "Value" FROM "SocialSessions" WHERE "SocialId" = {socialId}""").SingleAsync());
    }
}
