using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <summary>
    /// Rating per Club (ADR-0044): a Player's Rating moves from the Player to each of their memberships, so each Club
    /// rates its own members. Each Player's Rating is copied to every membership they have, asking to join included, so
    /// no draw or proposed ladder changes.
    /// </summary>
    /// <remarks>
    /// Regenerated on a rebase (a migration merged before it), keep this <see cref="Up"/> and <see cref="Down"/>: the
    /// scaffold drops the old column before adding the new one, which loses every Rating, and drops it in this release.
    /// </remarks>
    public partial class RatingPerClub : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Rating",
                table: "ClubMemberships",
                type: "integer",
                nullable: false,
                defaultValue: 1);

            // The new column filled from the old before anything drops it (EF Core docs, "Data operations: Transform
            // existing data").
            migrationBuilder.Sql("""
                UPDATE "ClubMemberships" AS m SET "Rating" = p."Rating"
                FROM "Players" AS p
                WHERE p."Id" = m."PlayerId";
                """);

            // Players."Rating" stays, unmapped, for one release: the revision before this one reads it while it still
            // serves on this schema (docs/architecture.md, "Release flow"). It has a default, so nothing that writes
            // Players now needs it. DropTypedRatingColumns drops it, a release later.
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // One Rating a Player again: the one from the Club they asked to join first. A Player in no Club keeps the one
            // the column still holds.
            migrationBuilder.Sql("""
                UPDATE "Players" AS p SET "Rating" = m."Rating"
                FROM (
                    SELECT DISTINCT ON ("PlayerId") "PlayerId", "Rating"
                    FROM "ClubMemberships"
                    ORDER BY "PlayerId", "RequestedAt", "ClubId"
                ) AS m
                WHERE m."PlayerId" = p."Id";
                """);

            migrationBuilder.DropColumn(
                name: "Rating",
                table: "ClubMemberships");
        }
    }
}
