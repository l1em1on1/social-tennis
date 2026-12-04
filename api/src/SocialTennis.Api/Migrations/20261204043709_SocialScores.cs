using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class SocialScores : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ScoredAt",
                table: "SocialGames",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Side1Games",
                table: "SocialGames",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Side2Games",
                table: "SocialGames",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<uint>(
                name: "xmin",
                table: "SocialGames",
                type: "xid",
                rowVersion: true,
                nullable: false,
                defaultValue: 0u);

            migrationBuilder.CreateTable(
                name: "SocialRoundPlaces",
                columns: table => new
                {
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Round = table.Column<int>(type: "integer", nullable: false),
                    Place = table.Column<int>(type: "integer", nullable: false),
                    EntryId = table.Column<Guid>(type: "uuid", nullable: true),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: true),
                    GuestName = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialRoundPlaces", x => new { x.SocialId, x.Date, x.Round, x.Place });
                    table.CheckConstraint("CK_SocialRoundPlaces_Guest", "(\"PlayerId\" IS NULL OR \"GuestName\" IS NULL)");
                    table.ForeignKey(
                        name: "FK_SocialRoundPlaces_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SocialRoundPlaces_SocialDraws_SocialId_Date",
                        columns: x => new { x.SocialId, x.Date },
                        principalTable: "SocialDraws",
                        principalColumns: new[] { "SocialId", "Date" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SocialRoundPlaces_SocialReplies_EntryId",
                        column: x => x.EntryId,
                        principalTable: "SocialReplies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_SocialGames_Score",
                table: "SocialGames",
                sql: "(\"Side1Games\" IS NULL) = (\"Side2Games\" IS NULL) AND (\"Side1Games\" IS NULL) = (\"ScoredAt\" IS NULL) AND (\"Side1Games\" IS NULL OR (\"Side1Games\" BETWEEN 0 AND 99 AND \"Side2Games\" BETWEEN 0 AND 99))");

            migrationBuilder.CreateIndex(
                name: "IX_SocialRoundPlaces_EntryId",
                table: "SocialRoundPlaces",
                column: "EntryId");

            migrationBuilder.CreateIndex(
                name: "IX_SocialRoundPlaces_PlayerId",
                table: "SocialRoundPlaces",
                column: "PlayerId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SocialRoundPlaces");

            migrationBuilder.DropCheckConstraint(
                name: "CK_SocialGames_Score",
                table: "SocialGames");

            migrationBuilder.DropColumn(
                name: "ScoredAt",
                table: "SocialGames");

            migrationBuilder.DropColumn(
                name: "Side1Games",
                table: "SocialGames");

            migrationBuilder.DropColumn(
                name: "Side2Games",
                table: "SocialGames");

            migrationBuilder.DropColumn(
                name: "xmin",
                table: "SocialGames");
        }
    }
}
