using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The migration that gives Clubs their courts (#352), on a database of its own at the migration before it: a Social's
/// number of courts and #344's names go, with nothing carried over (the owner, 2026-12-04). A Social there was picks
/// none, and its weeks follow it.
/// </summary>
public class ClubCourtsMigrationTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    private const string Before = "20261205090158_SocialScores";

    private const string ClubCourtsMigration = "20261205112034_ClubCourts";

    [Fact]
    public async Task Socials_made_before_pick_no_courts_and_their_weeks_follow_them()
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
                "Id", "ClubId", "Name", "Weekday", "StartTime", "EndTime", "RoundMinutes", "Courts", "CourtNames", "Format",
                "Singles", "KeepScores", "FirstDate", "CreatedAt")
            VALUES ({socialId}, {clubId}, {"Old Social"}, 4, TIME '19:00', TIME '21:00', 30, 3, ARRAY['Astro 3'], 1, 1, false, DATE '2026-12-03', now())
            """);
        await db.Database.ExecuteSqlAsync(
            $"""INSERT INTO "SocialSessions" ("SocialId", "Date", "Courts", "CourtNames") VALUES ({socialId}, DATE '2026-12-10', 2, ARRAY['Court 9'])""");

        await migrator.MigrateAsync(ClubCourtsMigration);

        Assert.Equal(
            0,
            await db.Database.SqlQuery<int>(
                $"""SELECT cardinality("CourtIds") AS "Value" FROM "Socials" WHERE "Id" = {socialId}""").SingleAsync());
        Assert.True(
            await db.Database.SqlQuery<bool>(
                $"""SELECT "CourtIds" IS NULL AS "Value" FROM "SocialSessions" WHERE "SocialId" = {socialId}""").SingleAsync());
        Assert.Equal(0, await db.Database.SqlQuery<int>($"""SELECT count(*)::int AS "Value" FROM "Courts" WHERE "ClubId" = {clubId}""").SingleAsync());
    }
}
