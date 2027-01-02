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

            // The version before this one still runs for a moment on this schema (docs/architecture.md, "Release flow"). Its
            // upsert names the nine columns, and the index on them has to take two Challenges for one User, so it finds no
            // conflict and the index on ten refuses the row. This makes its update for it. A later release drops this with that index.
            migrationBuilder.Sql("""
                CREATE FUNCTION "UpdateSameNotification"() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    UPDATE "UserNotifications" SET
                        "PlacePlayerIds" = NEW."PlacePlayerIds",
                        "CourtsToFill" = NEW."CourtsToFill",
                        "Opening" = NEW."Opening",
                        "Title" = NEW."Title",
                        "Lines" = NEW."Lines",
                        "LinkText" = NEW."LinkText",
                        "LinkPath" = NEW."LinkPath",
                        "SentAt" = NEW."SentAt",
                        "ReadAt" = NULL
                    WHERE "UserId" = NEW."UserId"
                        AND "GameId" IS NOT DISTINCT FROM NEW."GameId"
                        AND "SocialId" IS NOT DISTINCT FROM NEW."SocialId"
                        AND "PlayerId" IS NOT DISTINCT FROM NEW."PlayerId"
                        AND "WeekDate" IS NOT DISTINCT FROM NEW."WeekDate"
                        AND "ClubId" IS NOT DISTINCT FROM NEW."ClubId"
                        AND "TakenOffPlayerId" IS NOT DISTINCT FROM NEW."TakenOffPlayerId"
                        AND "LeagueId" IS NOT DISTINCT FROM NEW."LeagueId"
                        AND "CoachingSessionId" IS NOT DISTINCT FROM NEW."CoachingSessionId"
                        AND "ChallengeId" IS NULL;
                    RETURN CASE WHEN FOUND THEN NULL ELSE NEW END;
                END $$;

                CREATE TRIGGER "UpdateSameNotification" BEFORE INSERT ON "UserNotifications"
                FOR EACH ROW WHEN (NEW."ChallengeId" IS NULL) EXECUTE FUNCTION "UpdateSameNotification"();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DROP TRIGGER "UpdateSameNotification" ON "UserNotifications";
                DROP FUNCTION "UpdateSameNotification"();
                """);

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
