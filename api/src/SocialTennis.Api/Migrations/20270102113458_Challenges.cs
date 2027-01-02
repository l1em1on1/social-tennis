using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class Challenges : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~",
                table: "UserNotifications");

            migrationBuilder.AddColumn<Guid>(
                name: "ChallengeId",
                table: "UserNotifications",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "Challenges",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Kind = table.Column<int>(type: "integer", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    StartTime = table.Column<TimeOnly>(type: "time without time zone", nullable: true),
                    Court = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    CreatedById = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Ending = table.Column<int>(type: "integer", nullable: true),
                    EndedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    EndedById = table.Column<Guid>(type: "uuid", nullable: true),
                    ScoreFormat_GamesPerSet = table.Column<int>(type: "integer", nullable: true),
                    ScoreFormat_MatchTiebreakDecider = table.Column<bool>(type: "boolean", nullable: true),
                    ScoreFormat_SetsPerGame = table.Column<int>(type: "integer", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Challenges", x => x.Id);
                    table.CheckConstraint("CK_Challenges_Ending", "(\"Ending\" IS NULL) = (\"EndedAt\" IS NULL)");
                    table.ForeignKey(
                        name: "FK_Challenges_Clubs_ClubId",
                        column: x => x.ClubId,
                        principalTable: "Clubs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Challenges_Players_CreatedById",
                        column: x => x.CreatedById,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Challenges_Players_EndedById",
                        column: x => x.EndedById,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "ChallengePlayers",
                columns: table => new
                {
                    ChallengeId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    Side = table.Column<int>(type: "integer", nullable: false),
                    AcceptedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ChallengePlayers", x => new { x.ChallengeId, x.PlayerId });
                    table.CheckConstraint("CK_ChallengePlayers_Side", "\"Side\" IN (1, 2)");
                    table.ForeignKey(
                        name: "FK_ChallengePlayers_Challenges_ChallengeId",
                        column: x => x.ChallengeId,
                        principalTable: "Challenges",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ChallengePlayers_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_ChallengeId",
                table: "UserNotifications",
                column: "ChallengeId");

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId", "TakenOffPlayerId", "LeagueId", "CoachingSessionId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate~1",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId", "TakenOffPlayerId", "LeagueId", "CoachingSessionId", "ChallengeId" },
                unique: true)
                .Annotation("Npgsql:NullsDistinct", false);

            migrationBuilder.CreateIndex(
                name: "IX_ChallengePlayers_PlayerId",
                table: "ChallengePlayers",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_Challenges_ClubId",
                table: "Challenges",
                column: "ClubId");

            migrationBuilder.CreateIndex(
                name: "IX_Challenges_CreatedById",
                table: "Challenges",
                column: "CreatedById");

            migrationBuilder.CreateIndex(
                name: "IX_Challenges_EndedById",
                table: "Challenges",
                column: "EndedById");

            migrationBuilder.AddForeignKey(
                name: "FK_UserNotifications_Challenges_ChallengeId",
                table: "UserNotifications",
                column: "ChallengeId",
                principalTable: "Challenges",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_UserNotifications_Challenges_ChallengeId",
                table: "UserNotifications");

            migrationBuilder.DropTable(
                name: "ChallengePlayers");

            migrationBuilder.DropTable(
                name: "Challenges");

            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_ChallengeId",
                table: "UserNotifications");

            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~",
                table: "UserNotifications");

            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate~1",
                table: "UserNotifications");

            migrationBuilder.DropColumn(
                name: "ChallengeId",
                table: "UserNotifications");

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId", "TakenOffPlayerId", "LeagueId", "CoachingSessionId" },
                unique: true)
                .Annotation("Npgsql:NullsDistinct", false);
        }
    }
}
