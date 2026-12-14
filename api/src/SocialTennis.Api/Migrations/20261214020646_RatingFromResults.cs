using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <summary>
    /// Rating from results (ADR-0044): each membership's worked-out Rating, beside the typed one, and each Level change
    /// with its time. Each Level given before now is recorded as given before every game.
    /// </summary>
    /// <remarks>
    /// Regenerated on a rebase (a migration merged before it), keep the <c>INSERT</c> in <see cref="Up"/>. A Level the
    /// revision before sets while it still serves on this schema isn't recorded (docs/architecture.md, "Release flow"),
    /// so the worked-out Rating doesn't follow it until it's set again.
    /// </remarks>
    public partial class RatingFromResults : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "WorkedOutRating",
                table: "ClubMemberships",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "LevelChanges",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Level = table.Column<int>(type: "integer", nullable: true),
                    ChangedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LevelChanges", x => x.Id);
                    table.ForeignKey(
                        name: "FK_LevelChanges_ClubMemberships_PlayerId_ClubId",
                        columns: x => new { x.PlayerId, x.ClubId },
                        principalTable: "ClubMemberships",
                        principalColumns: new[] { "PlayerId", "ClubId" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_LevelChanges_PlayerId_ClubId",
                table: "LevelChanges",
                columns: new[] { "PlayerId", "ClubId" });

            migrationBuilder.Sql("""
                INSERT INTO "LevelChanges" ("Id", "PlayerId", "ClubId", "Level", "ChangedAt")
                SELECT gen_random_uuid(), "PlayerId", "ClubId", "Level", NULL
                FROM "ClubMemberships"
                WHERE "Level" IS NOT NULL;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "LevelChanges");

            migrationBuilder.DropColumn(
                name: "WorkedOutRating",
                table: "ClubMemberships");
        }
    }
}
