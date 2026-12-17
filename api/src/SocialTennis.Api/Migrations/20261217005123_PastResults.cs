using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class PastResults : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PastResultsUploads",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    UploadedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    SavedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PastResultsUploads", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PastResultsUploads_Clubs_ClubId",
                        column: x => x.ClubId,
                        principalTable: "Clubs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PastResultRefusals",
                columns: table => new
                {
                    UploadId = table.Column<Guid>(type: "uuid", nullable: false),
                    Sheet = table.Column<int>(type: "integer", nullable: false),
                    Row = table.Column<int>(type: "integer", nullable: false),
                    Reason = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PastResultRefusals", x => new { x.UploadId, x.Sheet, x.Row });
                    table.ForeignKey(
                        name: "FK_PastResultRefusals_PastResultsUploads_UploadId",
                        column: x => x.UploadId,
                        principalTable: "PastResultsUploads",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PastResults",
                columns: table => new
                {
                    UploadId = table.Column<Guid>(type: "uuid", nullable: false),
                    Sheet = table.Column<int>(type: "integer", nullable: false),
                    Row = table.Column<int>(type: "integer", nullable: false),
                    PlayedOn = table.Column<DateOnly>(type: "date", nullable: false),
                    Home = table.Column<List<string>>(type: "text[]", nullable: false),
                    Away = table.Column<List<string>>(type: "text[]", nullable: false),
                    HomeGames = table.Column<int>(type: "integer", nullable: false),
                    AwayGames = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PastResults", x => new { x.UploadId, x.Sheet, x.Row });
                    table.ForeignKey(
                        name: "FK_PastResults_PastResultsUploads_UploadId",
                        column: x => x.UploadId,
                        principalTable: "PastResultsUploads",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PastResultsUploads_ClubId_Preview",
                table: "PastResultsUploads",
                column: "ClubId",
                unique: true,
                filter: "\"SavedAt\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PastResultsUploads_ClubId_Saved",
                table: "PastResultsUploads",
                column: "ClubId",
                unique: true,
                filter: "\"SavedAt\" IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PastResultRefusals");

            migrationBuilder.DropTable(
                name: "PastResults");

            migrationBuilder.DropTable(
                name: "PastResultsUploads");
        }
    }
}
