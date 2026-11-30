using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class Substitutes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "GamesPlayed",
                columns: table => new
                {
                    GameId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    Side = table.Column<int>(type: "integer", nullable: false),
                    TeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReplacedPlayerId = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GamesPlayed", x => new { x.GameId, x.PlayerId });
                    table.ForeignKey(
                        name: "FK_GamesPlayed_Games_LeagueId_GameId",
                        columns: x => new { x.LeagueId, x.GameId },
                        principalTable: "Games",
                        principalColumns: new[] { "LeagueId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_GamesPlayed_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GamesPlayed_Players_ReplacedPlayerId",
                        column: x => x.ReplacedPlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GamesPlayed_Teams_LeagueId_TeamId",
                        columns: x => new { x.LeagueId, x.TeamId },
                        principalTable: "Teams",
                        principalColumns: new[] { "LeagueId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "GameSubstitutes",
                columns: table => new
                {
                    GameId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReplacedPlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    SubstitutePlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    NamedByPlayerId = table.Column<Guid>(type: "uuid", nullable: true),
                    NamedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    NamedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GameSubstitutes", x => new { x.GameId, x.ReplacedPlayerId });
                    table.ForeignKey(
                        name: "FK_GameSubstitutes_Games_LeagueId_GameId",
                        columns: x => new { x.LeagueId, x.GameId },
                        principalTable: "Games",
                        principalColumns: new[] { "LeagueId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_GameSubstitutes_Players_NamedByPlayerId",
                        column: x => x.NamedByPlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GameSubstitutes_Players_ReplacedPlayerId",
                        column: x => x.ReplacedPlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GameSubstitutes_Players_SubstitutePlayerId",
                        column: x => x.SubstitutePlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GameSubstitutes_Users_NamedByUserId",
                        column: x => x.NamedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_GamesPlayed_LeagueId_GameId",
                table: "GamesPlayed",
                columns: new[] { "LeagueId", "GameId" });

            migrationBuilder.CreateIndex(
                name: "IX_GamesPlayed_LeagueId_TeamId",
                table: "GamesPlayed",
                columns: new[] { "LeagueId", "TeamId" });

            migrationBuilder.CreateIndex(
                name: "IX_GamesPlayed_PlayerId",
                table: "GamesPlayed",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_GamesPlayed_ReplacedPlayerId",
                table: "GamesPlayed",
                column: "ReplacedPlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_GameId_SubstitutePlayerId",
                table: "GameSubstitutes",
                columns: new[] { "GameId", "SubstitutePlayerId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_LeagueId_GameId",
                table: "GameSubstitutes",
                columns: new[] { "LeagueId", "GameId" });

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_NamedByPlayerId",
                table: "GameSubstitutes",
                column: "NamedByPlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_NamedByUserId",
                table: "GameSubstitutes",
                column: "NamedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_ReplacedPlayerId",
                table: "GameSubstitutes",
                column: "ReplacedPlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_SubstitutePlayerId",
                table: "GameSubstitutes",
                column: "SubstitutePlayerId");

            // Who played each Game already scored: there were no Substitutes before this, so its Teams' members,
            // each in their Team's place on its Side.
            migrationBuilder.Sql("""
                INSERT INTO "GamesPlayed" ("GameId", "PlayerId", "LeagueId", "Side", "TeamId", "ReplacedPlayerId")
                SELECT s."GameId", p."PlayerId", s."LeagueId", s."Side", s."TeamId", NULL
                FROM "Scores" AS sc
                JOIN "GameSides" AS s ON s."GameId" = sc."GameId"
                JOIN "LeagueParticipants" AS p ON p."LeagueId" = s."LeagueId" AND p."TeamId" = s."TeamId";
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "GamesPlayed");

            migrationBuilder.DropTable(
                name: "GameSubstitutes");
        }
    }
}
