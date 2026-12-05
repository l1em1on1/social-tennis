using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <summary>
    /// Level per Club (#340, ADR-0038's amendment): a Player's Level moves from the Player to each of their
    /// memberships, so each Club sets its own. Each Player's Level is copied to every membership they have, asking to
    /// join included, before <c>Players.Level</c> goes.
    /// </summary>
    /// <remarks>
    /// Regenerated on a rebase (a migration merged before it), keep this <see cref="Up"/> and <see cref="Down"/>:
    /// the scaffold drops the old column before adding the new one, which loses every Level.
    /// </remarks>
    public partial class LevelPerClub : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Level",
                table: "ClubMemberships",
                type: "integer",
                nullable: true);

            migrationBuilder.Sql("""
                UPDATE "ClubMemberships" AS m SET "Level" = p."Level"
                FROM "Players" AS p
                WHERE p."Id" = m."PlayerId" AND p."Level" IS NOT NULL;
                """);

            migrationBuilder.DropColumn(
                name: "Level",
                table: "Players");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Level",
                table: "Players",
                type: "integer",
                nullable: true);

            // One Level a Player again: the one from the Club they asked to join first, of those that gave one.
            migrationBuilder.Sql("""
                UPDATE "Players" AS p SET "Level" = (
                    SELECT m."Level" FROM "ClubMemberships" AS m
                    WHERE m."PlayerId" = p."Id" AND m."Level" IS NOT NULL
                    ORDER BY m."RequestedAt", m."ClubId"
                    LIMIT 1);
                """);

            migrationBuilder.DropColumn(
                name: "Level",
                table: "ClubMemberships");
        }
    }
}
