using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <summary>
    /// No role, no League (#341, ADR-0034's amendment of 2026-12-04): a League given to someone counts only while they
    /// hold the League manager role in its Club. Up gives the role to everyone given a League in a Club where they hold
    /// no role that runs Leagues, so nobody who ran one loses it on deploy. A Club manager's role covers it, so they get
    /// no second row; nor does anyone who already holds it. Someone who has left the Club gets it too, as their League
    /// stayed theirs. Data only: the model doesn't change.
    /// </summary>
    public partial class LeagueManagerRoles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // ClubRoleKind.Manager is 1 and LeagueManager 2. DISTINCT: one User given two Leagues of a Club gets one row.
            migrationBuilder.Sql(
                """
                INSERT INTO "ClubRoles" ("ClubId", "UserId", "Kind", "GrantedAt")
                SELECT DISTINCT l."ClubId", m."UserId", 2, now()
                FROM "LeagueManagers" m
                JOIN "Leagues" l ON l."Id" = m."LeagueId"
                WHERE NOT EXISTS (
                    SELECT 1 FROM "ClubRoles" r
                    WHERE r."ClubId" = l."ClubId" AND r."UserId" = m."UserId" AND r."Kind" IN (1, 2));
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // The roles stay: a row Up gave can't be told from one a Club manager gave before or since, and the code
            // before this lets a League manager create Leagues and run what they're given, with the role or without.
        }
    }
}
