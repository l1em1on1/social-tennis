using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class DropLeftoverNotificationIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId",
                table: "UserNotifications");

            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate",
                table: "UserNotifications");

            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~",
                table: "UserNotifications");

            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate~1",
                table: "UserNotifications");

            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate~2",
                table: "UserNotifications");

            migrationBuilder.RenameIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate~3",
                table: "UserNotifications",
                newName: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~",
                table: "UserNotifications",
                newName: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate~3");

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId", "WeekDate" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate~1",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId", "TakenOffPlayerId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate~2",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId", "TakenOffPlayerId", "LeagueId" },
                unique: true);
        }
    }
}
